import type {
  ExerciseMode,
  SessionCard,
  SingleExerciseMode,
  VocabItem,
} from '../types';

export interface DiffSegment {
  char: string;
  status: 'match' | 'missing' | 'extra' | 'wrong';
}

export interface TranslateCheckResult {
  isCorrect: boolean;
  normalizedInput: string;
  normalizedTarget: string;
  diff: DiffSegment[];
}

export interface StreakUpdateResult {
  dailyStreak: number;
  streakFreezes: number;
  earnedFreeze: boolean;
  usedFreeze: boolean;
  lastPracticeDate: string;
}

const SINGLE_MODES: SingleExerciseMode[] = [
  'flashcard',
  'multiple_choice',
  'smart_translate',
  'letter_builder',
];

const STREAK_MILESTONE_BONUS_TABLE: Record<number, number> = {
  5: 5,
  10: 10,
  15: 20,
  20: 40,
  25: 80,
  30: 160,
  35: 240,
  40: 480,
};

/**
 * Returns the one-time bonus awarded at exact 5-step consecutive answer streak milestones:
 * 5->5, 10->10, 15->20, 20->40, 25->80, 30->160, 35->240, 40->480,
 * and every subsequent 5 steps (45, 50, 55...) doubles the previous bonus (960, 1920, 3840...).
 */
export function getStreakMilestoneBonus(streak: number): number {
  if (!Number.isFinite(streak) || streak < 5 || streak % 5 !== 0) {
    return 0;
  }
  if (streak in STREAK_MILESTONE_BONUS_TABLE) {
    return STREAK_MILESTONE_BONUS_TABLE[streak];
  }
  const stepsBeyond40 = (streak - 40) / 5;
  return 480 * Math.pow(2, stepsBeyond40);
}

/**
 * Returns base points per correct answer:
 * - 2 points for typing mode ('smart_translate')
 * - 1 point for matching / multiple choice ('speed_match', 'multiple_choice', etc.)
 */
export function getBasePointsForMode(mode: ExerciseMode): number {
  return mode === 'smart_translate' ? 2 : 1;
}

export interface AnswerScoreOutcome {
  nextStreak: number;
  basePointsEarned: number;
  milestoneBonus: number;
  totalPointsEarned: number;
  hitMilestone: number | null;
}

/**
 * Evaluates consecutive answer streak, resets to 0 on error (unless streakShield is active),
 * and calculates base points (+1 or +2) plus immediate one-time milestone bonus.
 */
export function evaluateAnswerPoints(params: {
  basePoints: number;
  currentStreak: number;
  wasCorrect: boolean;
  streakShield?: boolean;
  ownerMultiplier?: number;
}): AnswerScoreOutcome {
  const {
    basePoints,
    currentStreak,
    wasCorrect,
    streakShield = false,
    ownerMultiplier = 1,
  } = params;

  if (!wasCorrect) {
    return {
      nextStreak: streakShield ? currentStreak : 0,
      basePointsEarned: 0,
      milestoneBonus: 0,
      totalPointsEarned: 0,
      hitMilestone: null,
    };
  }

  const nextStreak = currentStreak + 1;
  const safeMult = Math.max(1, ownerMultiplier);
  const basePointsEarned = Math.round(basePoints * safeMult);
  const milestoneBonus = getStreakMilestoneBonus(nextStreak);
  const hitMilestone = milestoneBonus > 0 ? nextStreak : null;

  return {
    nextStreak,
    basePointsEarned,
    milestoneBonus,
    totalPointsEarned: basePointsEarned + milestoneBonus,
    hitMilestone,
  };
}

/**
 * Splits vocabulary items into matching rounds of up to `batchSize` pairs without leaving a 1-item round.
 */
export function buildMatchRounds(
  items: VocabItem[],
  batchSize: number = 4
): VocabItem[][] {
  if (items.length === 0) return [];
  if (items.length <= batchSize) return [items];

  const rounds: VocabItem[][] = [];
  let cursor = 0;
  while (cursor < items.length) {
    const remaining = items.length - cursor;
    if (remaining === batchSize + 1 && batchSize >= 2) {
      // Split e.g. 5 remaining into [3, 2] instead of [4, 1]
      rounds.push(items.slice(cursor, cursor + (batchSize - 1)));
      cursor += batchSize - 1;
    } else {
      rounds.push(items.slice(cursor, cursor + batchSize));
      cursor += batchSize;
    }
  }
  return rounds;
}

/**
 * Legacy helper kept for backward-compatibility with existing imports.
 */
export function getComboMultiplier(combo: number): number {
  if (combo >= 10) return 2.0;
  if (combo >= 5) return 1.5;
  if (combo >= 3) return 1.2;
  return 1.0;
}

/**
 * Legacy helper kept for backward-compatibility with existing imports.
 */
export function calculateAwardedPoints(
  basePoints: number,
  combo: number,
  ownerMultiplier: number = 1,
  speedBonus: number = 0
): number {
  const comboMult = getComboMultiplier(combo);
  const safeOwnerMult = Math.max(1, ownerMultiplier);
  return Math.round((basePoints * comboMult + speedBonus) * safeOwnerMult);
}

/**
 * Builds an initial practice queue from vocabulary items and selected mode.
 */
export function buildSessionQueue(
  items: VocabItem[],
  mode: ExerciseMode
): SessionCard[] {
  return items.map((item, idx) => {
    const resolvedMode: SingleExerciseMode =
      mode === 'mixed'
        ? SINGLE_MODES[idx % SINGLE_MODES.length]
        : mode === 'speed_match'
          ? 'speed_match'
          : mode;
    return {
      item,
      mode: resolvedMode,
      attemptCount: 0,
    };
  });
}

/**
 * Adaptive spaced-repetition queue transition:
 * - On correct answer: removes current card from queue.
 * - On incorrect answer: increments attemptCount and re-inserts the card 2 positions later (or at end).
 */
export function advanceAdaptiveQueue(
  queue: SessionCard[],
  wasCorrect: boolean
): SessionCard[] {
  if (queue.length === 0) return [];
  const [current, ...rest] = queue;
  if (wasCorrect) {
    return rest;
  }
  const updatedCard: SessionCard = {
    ...current,
    attemptCount: current.attemptCount + 1,
    // Switch flashcard/match retry into active recall for reinforcement if needed
    mode: current.mode,
  };
  const insertAt = Math.min(2, rest.length);
  return [...rest.slice(0, insertAt), updatedCard, ...rest.slice(insertAt)];
}

/**
 * Strips diacritical marks when leniency is enabled and normalizes whitespace & casing.
 */
export function normalizeAnswer(text: string, diacriticsLenient: boolean): string {
  const collapsed = text.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!diacriticsLenient) {
    return collapsed.normalize('NFC');
  }
  return collapsed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Validates Smart Translate input and computes character-level diff feedback.
 */
export function evaluateTranslation(
  userInput: string,
  expectedTarget: string,
  diacriticsLenient: boolean
): TranslateCheckResult {
  const normalizedInput = normalizeAnswer(userInput, diacriticsLenient);
  const normalizedTarget = normalizeAnswer(expectedTarget, diacriticsLenient);
  const exactCleanInput = userInput.trim().replace(/\s+/g, ' ');
  const exactCleanTarget = expectedTarget.trim().replace(/\s+/g, ' ');

  const isCorrect =
    normalizedInput.length > 0 && normalizedInput === normalizedTarget;

  // Compute LCS-based character diff on trimmed lowercased strings for clear feedback
  const a = exactCleanInput.toLowerCase();
  const b = exactCleanTarget.toLowerCase();
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const reversed: DiffSegment[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      reversed.push({ char: exactCleanTarget[j - 1], status: 'match' });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      reversed.push({ char: exactCleanTarget[j - 1], status: 'missing' });
      j--;
    } else {
      reversed.push({ char: exactCleanInput[i - 1], status: 'extra' });
      i--;
    }
  }

  return {
    isCorrect,
    normalizedInput,
    normalizedTarget,
    diff: reversed.reverse(),
  };
}

/**
 * Generates multiple-choice distractors deterministically or shuffled from sibling items.
 */
export function buildMultipleChoiceOptions(
  targetItem: VocabItem,
  allItems: VocabItem[],
  seedOffset: number = 0
): string[] {
  const pool = allItems
    .filter(
      (i) =>
        i.id !== targetItem.id &&
        i.translation.trim().toLowerCase() !==
          targetItem.translation.trim().toLowerCase()
    )
    .map((i) => i.translation);

  const uniqueDistractors = Array.from(new Set(pool));
  const fallbackDistractors = [
    'la ventana',
    'el camino',
    'la sombra',
    'el momento',
  ];
  while (uniqueDistractors.length < 3) {
    const fb = fallbackDistractors[uniqueDistractors.length % fallbackDistractors.length];
    if (
      !uniqueDistractors.includes(fb) &&
      fb.toLowerCase() !== targetItem.translation.toLowerCase()
    ) {
      uniqueDistractors.push(fb);
    } else {
      uniqueDistractors.push(`option ${uniqueDistractors.length + 1}`);
    }
  }

  const options = [targetItem.translation, ...uniqueDistractors.slice(0, 3)];
  // Deterministic Fisher-Yates using item id + seedOffset so SSR/tests stay predictable
  let hash = seedOffset;
  for (let k = 0; k < targetItem.id.length; k++) {
    hash = (hash * 31 + targetItem.id.charCodeAt(k)) >>> 0;
  }
  for (let k = options.length - 1; k > 0; k--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const swapIdx = hash % (k + 1);
    const tmp = options[k];
    options[k] = options[swapIdx];
    options[swapIdx] = tmp;
  }
  return options;
}

/**
 * Splits a target word/phrase into shuffled tappable tiles for Syllable/Letter Builder.
 */
export function buildLetterTiles(
  target: string,
  seed: number = 7
): { id: string; char: string }[] {
  const clean = target.trim().replace(/\s+/g, ' ');
  const chars = Array.from(clean).map((char, idx) => ({
    id: `${idx}-${char}`,
    char,
  }));
  // Shuffle tiles deterministically based on seed
  let state = seed || 7;
  for (let i = chars.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars;
}

/**
 * Parses bulk text / CSV vocabulary input.
 * Supports:
 * - term [TAB] translation [TAB] example
 * - term - translation - example
 * - term — translation
 * - term, translation, example
 * - term; translation; example
 */
export function parseBulkVocabulary(
  rawText: string
): Array<{ term: string; translation: string; exampleSentence: string }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const results: Array<{
    term: string;
    translation: string;
    exampleSentence: string;
  }> = [];

  for (const line of lines) {
    let parts: string[] = [];
    if (line.includes('\t')) {
      parts = line.split('\t');
    } else if (line.includes(' — ')) {
      parts = line.split(' — ');
    } else if (line.includes(' - ')) {
      parts = line.split(' - ');
    } else if (line.includes(';')) {
      parts = line.split(';');
    } else if (line.includes(',')) {
      parts = line.split(',');
    } else if (line.includes(' : ')) {
      parts = line.split(' : ');
    }

    const cleaned = parts.map((p) => p.trim().replace(/^["']|["']$/g, ''));
    if (cleaned.length >= 2 && cleaned[0] && cleaned[1]) {
      results.push({
        term: cleaned[0],
        translation: cleaned[1],
        exampleSentence: cleaned[2] ?? '',
      });
    }
  }

  return results;
}

/**
 * Parses raw OCR-extracted lines from textbook photos or printed word lists into editable pairs.
 * Strips numbering/bullets (e.g. "1.", "2)", "•", "*") and handles dashes, colons, equals, tabs, or wide spacing.
 */
export function parseOcrVocabulary(
  ocrText: string
): Array<{ term: string; translation: string; exampleSentence: string }> {
  const rawLines = ocrText
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:\d+[.)]\s*|[-•*▪◦]\s+)/, '')
        .trim()
    )
    .filter((line) => line.length >= 3);

  const results: Array<{
    term: string;
    translation: string;
    exampleSentence: string;
  }> = [];

  for (const line of rawLines) {
    let parts: string[] = [];
    if (line.includes('\t')) {
      parts = line.split('\t');
    } else if (/\s+[—–-]\s+/.test(line)) {
      parts = line.split(/\s+[—–-]\s+/);
    } else if (/\s*=\s*/.test(line)) {
      parts = line.split(/\s*=\s*/);
    } else if (/\s*:\s+/.test(line)) {
      parts = line.split(/\s*:\s+/);
    } else if (line.includes(';')) {
      parts = line.split(';');
    } else if (/\s{2,}/.test(line)) {
      parts = line.split(/\s{2,}/);
    }

    const cleaned = parts.map((p) => p.trim().replace(/^["']|["']$/g, ''));
    if (cleaned.length >= 2 && cleaned[0] && cleaned[1]) {
      results.push({
        term: cleaned[0],
        translation: cleaned[1],
        exampleSentence: cleaned[2] ?? '',
      });
    }
  }

  return results;
}

/**
 * Computes updated daily streak and streak freeze count for a completed session.
 */
export function computeStreakUpdate(
  currentStreak: number,
  currentFreezes: number,
  lastPracticeDate: string | null,
  todayIsoDate: string
): StreakUpdateResult {
  if (!lastPracticeDate) {
    return {
      dailyStreak: 1,
      streakFreezes: currentFreezes,
      earnedFreeze: false,
      usedFreeze: false,
      lastPracticeDate: todayIsoDate,
    };
  }

  if (lastPracticeDate === todayIsoDate) {
    return {
      dailyStreak: Math.max(1, currentStreak),
      streakFreezes: currentFreezes,
      earnedFreeze: false,
      usedFreeze: false,
      lastPracticeDate: todayIsoDate,
    };
  }

  const prevMs = Date.parse(`${lastPracticeDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIsoDate}T00:00:00Z`);
  const diffDays = Math.round((todayMs - prevMs) / 86_400_000);

  if (diffDays === 1) {
    const nextStreak = currentStreak + 1;
    const earnedFreeze = nextStreak > 0 && nextStreak % 7 === 0;
    return {
      dailyStreak: nextStreak,
      streakFreezes: currentFreezes + (earnedFreeze ? 1 : 0),
      earnedFreeze,
      usedFreeze: false,
      lastPracticeDate: todayIsoDate,
    };
  }

  if (diffDays === 2 && currentFreezes > 0) {
    const nextStreak = currentStreak + 1;
    const earnedFreeze = nextStreak > 0 && nextStreak % 7 === 0;
    return {
      dailyStreak: nextStreak,
      streakFreezes: currentFreezes - 1 + (earnedFreeze ? 1 : 0),
      earnedFreeze,
      usedFreeze: true,
      lastPracticeDate: todayIsoDate,
    };
  }

  return {
    dailyStreak: 1,
    streakFreezes: currentFreezes,
    earnedFreeze: false,
    usedFreeze: false,
    lastPracticeDate: todayIsoDate,
  };
}

/**
 * Generates an unambiguous 6-character classroom join code.
 */
export function generateClassCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}
