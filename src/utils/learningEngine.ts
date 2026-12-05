import type {
  AppLanguage,
  EightModeType,
  ExerciseMode,
  PracticeDifficulty,
  SessionCard,
  SingleExerciseMode,
  VocabItem,
} from '../types';
import { normalizeBcp47Lang } from './sound';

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

export const FIRST_COMPLETION_EIGHT_CYCLE: EightModeType[] = [
  'A_choice',
  'E_missing_letters',
  'D_pairs',
  'G_typing',
  'B_spelling',
  'C_pexeso',
  'F_visual',
  'H_listening',
];

export const ONE_PT_EIGHT_CYCLE: EightModeType[] = [
  'A_choice',
  'B_spelling',
  'C_pexeso',
  'D_pairs',
  'E_missing_letters',
];

export const TWO_PT_EIGHT_CYCLE: EightModeType[] = [
  'G_typing',
  'H_listening',
  'F_visual',
];

/**
 * Returns the ordered exercise cycle for a practice session:
 * - First completion (uncompleted pack): rotates all 8 modes (choice, pairs, letters, typing, listening, visual).
 * - Unlocked 1pt mode: strictly the 5 click/tap minigames without full-word typing.
 * - Unlocked 2pt mode: strictly the 3 exact keyboard-typing exercises (translate, listen & write, visual).
 */
export function getPracticeModeCycle(
  isFirstCompletion: boolean,
  difficulty: PracticeDifficulty,
  itemCount: number,
  hasCustomImages: boolean = true
): EightModeType[] {
  const allowPairs = itemCount >= 2;
  let cycle: EightModeType[];
  if (isFirstCompletion) {
    cycle = allowPairs
      ? FIRST_COMPLETION_EIGHT_CYCLE
      : FIRST_COMPLETION_EIGHT_CYCLE.filter((m) => m !== 'C_pexeso' && m !== 'D_pairs');
  } else if (difficulty === '2pt') {
    cycle = TWO_PT_EIGHT_CYCLE;
  } else {
    cycle = allowPairs
      ? ONE_PT_EIGHT_CYCLE
      : ONE_PT_EIGHT_CYCLE.filter((m) => m !== 'C_pexeso' && m !== 'D_pairs');
  }

  return hasCustomImages ? cycle : cycle.filter((m) => m !== 'F_visual');
}

export const DEFAULT_SESSION_STEPS = 50;

/**
 * Decouples session length from raw word count so even small 3-word lessons
 * run a full mixed practice sequence (default 50 steps) while larger sets (>50 words)
 * cover at least every unique word once.
 */
export function getSessionStepTarget(
  uniqueWordCount: number,
  requestedSteps: number = DEFAULT_SESSION_STEPS
): number {
  if (!Number.isFinite(uniqueWordCount) || uniqueWordCount <= 0) return 0;
  return Math.max(Math.max(1, Math.floor(requestedSteps)), Math.floor(uniqueWordCount));
}

/**
 * Validates custom image URLs for safe rendering (strictly data:image raster base64 or https URLs).
 */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Returns base LexiPoints awarded per correct answer:
 * - +3 pts during first-time completion of an uncompleted package
 * - +2 pts in 2-point exact typing mode
 * - +1 pt in 1-point click/choice minigame mode
 */
export function getPointsPerCorrectAnswer(
  isFirstCompletion: boolean,
  difficulty: PracticeDifficulty
): number {
  if (isFirstCompletion) return 3;
  return difficulty === '2pt' ? 2 : 1;
}

/**
 * Returns base points per correct answer:
 * - 3 points during first completion ('first_completion')
 * - 2 points for typing mode ('smart_translate')
 * - 1 point for matching / multiple choice ('speed_match', 'multiple_choice', etc.)
 */
export function getBasePointsForMode(mode: ExerciseMode): number {
  if (mode === 'first_completion') return 3;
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
 * Deduplicates vocabulary items by both unique ID and normalized term text
 * (case-insensitive, collapsed whitespace) so memory boards & decks never contain duplicate cards.
 */
export function deduplicateVocabItems(items: VocabItem[]): VocabItem[] {
  const seenIds = new Set<string>();
  const seenTerms = new Set<string>();
  const unique: VocabItem[] = [];

  for (const item of items) {
    const cleanTerm = item.term.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!item.id || !cleanTerm) continue;
    if (seenIds.has(item.id) || seenTerms.has(cleanTerm)) continue;
    seenIds.add(item.id);
    seenTerms.add(cleanTerm);
    unique.push(item);
  }

  return unique;
}

/**
 * Unbiased Fisher-Yates in-place shuffle returning a new array.
 */
export function shuffleFisherYates<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export const WORD_COOLDOWN_WINDOW = 10;

/**
 * Creates a Fisher-Yates shuffled cycle deck of unique vocabulary items:
 * - Cycles through all unique words once before any word repeats.
 * - Enforces up to a `cooldownWindow` (default 10) step cooldown from `recentWordIds`
 *   (scaling gracefully to `unique.length - 1` for smaller sets so small sets never hang).
 * - Gives a subtle front-half priority boost to recently missed words among non-cooldown items.
 */
export function createRotatedQueue(
  items: VocabItem[],
  options: {
    prevLastWordId?: string | null;
    recentWordIds?: string[];
    missedWordIds?: Iterable<string>;
    cooldownWindow?: number;
    rng?: () => number;
  } = {}
): VocabItem[] {
  const {
    prevLastWordId = null,
    recentWordIds = [],
    missedWordIds = [],
    cooldownWindow = WORD_COOLDOWN_WINDOW,
    rng = Math.random,
  } = options;

  const unique = deduplicateVocabItems(items);
  if (unique.length <= 1) return unique;

  const missedSet = new Set(missedWordIds);
  const shuffled = shuffleFisherYates(unique, rng);

  // Subtle weighted prioritization: pull missed words forward (with randomized order)
  let ordered: VocabItem[];
  if (missedSet.size > 0) {
    const missedBucket = shuffled.filter((it) => missedSet.has(it.id));
    const regularBucket = shuffled.filter((it) => !missedSet.has(it.id));
    ordered = [...missedBucket, ...regularBucket];
  } else {
    ordered = shuffled;
  }

  // Enforce up to `cooldownWindow` step spacing scaled safely to `unique.length - 1`
  const effectiveCooldown = Math.min(
    Math.max(1, cooldownWindow),
    Math.max(0, unique.length - 1)
  );

  // Deduplicate recent IDs preserving most-recent position
  const dedupedRecent: string[] = [];
  for (let i = Math.max(0, recentWordIds.length - effectiveCooldown * 2); i < recentWordIds.length; i++) {
    const id = recentWordIds[i];
    const existingIdx = dedupedRecent.indexOf(id);
    if (existingIdx >= 0) dedupedRecent.splice(existingIdx, 1);
    dedupedRecent.push(id);
  }
  if (prevLastWordId) {
    const existingIdx = dedupedRecent.indexOf(prevLastWordId);
    if (existingIdx >= 0) dedupedRecent.splice(existingIdx, 1);
    dedupedRecent.push(prevLastWordId);
  }

  const activeRecentWindow = dedupedRecent.slice(-effectiveCooldown);
  const recentRank = new Map<string, number>();
  activeRecentWindow.forEach((id, idx) => {
    recentRank.set(id, idx);
  });

  if (recentRank.size === 0) {
    return ordered;
  }

  const freshItems = ordered.filter((it) => !recentRank.has(it.id));
  const cooledItems = ordered
    .filter((it) => recentRank.has(it.id))
    .sort((a, b) => (recentRank.get(a.id) ?? 0) - (recentRank.get(b.id) ?? 0));

  return [...freshItems, ...cooledItems];
}

export interface RotatableQueueEntry {
  item: VocabItem;
  attemptCount: number;
}

/**
 * Computes the safe effective cooldown window scaled to set size so small sets
 * (e.g. 3 words -> cooldown 2) rotate cleanly without deadlocking while larger sets
 * enforce up to 10-step spacing.
 */
export function getEffectiveCooldownWindow(
  uniqueWordCount: number,
  cooldownWindow: number = WORD_COOLDOWN_WINDOW
): number {
  if (uniqueWordCount <= 1) return 0;
  return Math.min(Math.max(1, cooldownWindow), Math.max(1, uniqueWordCount - 1));
}

/**
 * Builds an evenly distributed multi-round schedule of `targetSteps` exercises
 * across `items`:
 * - Every unique word appears `floor(targetSteps/N)` or `ceil(targetSteps/N)` times.
 * - Strictly avoids back-to-back repeats whenever `N > 1`.
 * - Enforces up to `cooldownWindow` (default 10, scaled safely to `N - 1`) step spacing.
 */
export function createBalancedSessionSchedule(
  items: VocabItem[],
  targetSteps: number = DEFAULT_SESSION_STEPS,
  options: {
    recentWordIds?: string[];
    missedWordIds?: Iterable<string>;
    cooldownWindow?: number;
    rng?: () => number;
  } = {}
): VocabItem[] {
  const {
    recentWordIds = [],
    missedWordIds = [],
    cooldownWindow = WORD_COOLDOWN_WINDOW,
    rng = Math.random,
  } = options;

  const unique = deduplicateVocabItems(items);
  if (unique.length === 0 || targetSteps <= 0) return [];
  if (unique.length === 1) {
    return Array.from({ length: targetSteps }, () => unique[0]);
  }

  const effectiveCooldown = getEffectiveCooldownWindow(unique.length, cooldownWindow);
  const missedSet = new Set(missedWordIds);
  const schedule: VocabItem[] = [];
  const seededHistory = [...recentWordIds.slice(-effectiveCooldown * 2)];

  const fullRounds = Math.floor(targetSteps / unique.length);
  const remainder = targetSteps % unique.length;

  const appendRound = (poolInput: VocabItem[]) => {
    const roundStartIdx = schedule.length;
    const pool = [...poolInput];

    while (pool.length > 0) {
      const combinedIds = [
        ...seededHistory,
        ...schedule.map((it) => it.id),
      ];
      const activeWindow = combinedIds.slice(-effectiveCooldown);
      const recentRank = new Map<string, number>();
      activeWindow.forEach((id, idx) => recentRank.set(id, idx));

      const prevId = schedule.length > 0 ? schedule[schedule.length - 1].id : combinedIds[combinedIds.length - 1] ?? null;

      let pickIdx = pool.findIndex((it) => !recentRank.has(it.id) && it.id !== prevId);
      if (pickIdx < 0) {
        // Fallback: pick oldest-seen item inside window that differs from prevId
        let bestRank = Number.POSITIVE_INFINITY;
        for (let i = 0; i < pool.length; i++) {
          if (prevId && pool[i].id === prevId) continue;
          const rank = recentRank.get(pool[i].id) ?? -1;
          if (rank < bestRank) {
            bestRank = rank;
            pickIdx = i;
          }
        }
      }

      if (pickIdx >= 0) {
        const [chosen] = pool.splice(pickIdx, 1);
        schedule.push(chosen);
      } else {
        // Only possible when pool.length === 1 and sole remaining item equals prevId:
        // repair by swapping with an earlier safe slot inside the current round.
        const soleItem = pool.pop()!;
        let swapped = false;
        for (let k = schedule.length - 2; k >= roundStartIdx; k--) {
          const candidate = schedule[k];
          const leftId = k > 0 ? schedule[k - 1].id : null;
          const rightId = k + 1 < schedule.length ? schedule[k + 1].id : null;
          if (
            candidate.id !== prevId &&
            soleItem.id !== leftId &&
            soleItem.id !== rightId
          ) {
            schedule[k] = soleItem;
            schedule.push(candidate);
            swapped = true;
            break;
          }
        }
        if (!swapped) {
          schedule.push(soleItem);
        }
      }
    }
  };

  for (let r = 0; r < fullRounds; r++) {
    const shuffled = shuffleFisherYates(unique, rng);
    const ordered =
      r === 0 && missedSet.size > 0
        ? [
            ...shuffled.filter((it) => missedSet.has(it.id)),
            ...shuffled.filter((it) => !missedSet.has(it.id)),
          ]
        : shuffled;
    appendRound(ordered);
  }

  if (remainder > 0) {
    const recentTail = new Set(
      [...seededHistory, ...schedule.map((it) => it.id)].slice(-effectiveCooldown)
    );
    const shuffled = shuffleFisherYates(unique, rng);
    const nonRecent = shuffled.filter((it) => !recentTail.has(it.id));
    const recentRest = shuffled.filter((it) => recentTail.has(it.id));
    const partialPool = [
      ...nonRecent.filter((it) => missedSet.has(it.id)),
      ...nonRecent.filter((it) => !missedSet.has(it.id)),
      ...recentRest,
    ].slice(0, remainder);
    appendRound(partialPool);
  }

  return schedule;
}

/**
 * Advances a session queue after an answer or multi-pair round while enforcing up to a
 * `cooldownWindow` (default 10) step gap before any shown/missed word reappears,
 * gracefully scaling down for smaller sets (< 10 unique words).
 */
export function advanceRotationQueue<T extends RotatableQueueEntry>(
  queue: T[],
  params: {
    wasCorrect: boolean;
    lastWordId: string | null;
    recentWordIds: string[];
    missedWordIds?: Set<string>;
    completedItemIds?: string[];
    consumedItemId?: string | null;
    cooldownWindow?: number;
  }
): T[] {
  const {
    wasCorrect,
    lastWordId,
    recentWordIds,
    missedWordIds,
    completedItemIds,
    consumedItemId = null,
    cooldownWindow = WORD_COOLDOWN_WINDOW,
  } = params;

  let nextQueue = [...queue];

  if (completedItemIds && completedItemIds.length > 0) {
    // Consume one occurrence per completed pair item so balanced multi-round queues stay intact
    for (const doneId of completedItemIds) {
      const idx = nextQueue.findIndex((q) => q.item.id === doneId);
      if (idx >= 0) {
        nextQueue.splice(idx, 1);
      } else if (nextQueue.length > 0) {
        nextQueue.shift();
      }
    }
  } else if (consumedItemId && nextQueue.length > 0 && nextQueue[0].item.id !== consumedItemId) {
    // e.g. F_visual picked an image-bearing word further down the queue
    const idx = nextQueue.findIndex((q) => q.item.id === consumedItemId);
    if (wasCorrect) {
      if (idx >= 0) {
        nextQueue.splice(idx, 1);
      } else {
        nextQueue.shift();
      }
    } else if (idx >= 0) {
      const [missedEntry] = nextQueue.splice(idx, 1);
      const retryEntry = { ...missedEntry, attemptCount: missedEntry.attemptCount + 1 };
      const uniqueCount = new Set(nextQueue.map((q) => q.item.id)).size + 1;
      const effectiveWin = getEffectiveCooldownWindow(uniqueCount, cooldownWindow);
      const offset = Math.min(nextQueue.length, Math.max(effectiveWin, Math.ceil(nextQueue.length * 0.35)));
      nextQueue.splice(offset, 0, retryEntry);
    }
  } else if (nextQueue.length > 0) {
    const [head, ...rest] = nextQueue;
    if (wasCorrect) {
      nextQueue = rest;
    } else {
      const retryEntry = {
        ...head,
        attemptCount: head.attemptCount + 1,
      };
      // Space missed item by up to `cooldownWindow` steps scaled to remaining queue size
      const weightedOffset = Math.min(
        rest.length,
        Math.max(cooldownWindow, Math.ceil(rest.length * 0.5))
      );
      nextQueue = [
        ...rest.slice(0, weightedOffset),
        retryEntry,
        ...rest.slice(weightedOffset),
      ];
    }
  }

  if (nextQueue.length <= 1) {
    return nextQueue;
  }

  const uniqueRemainingIds = new Set(nextQueue.map((q) => q.item.id));
  if (uniqueRemainingIds.size <= 1) {
    return nextQueue;
  }

  // Build ordered recency rank over the full cooldown window (falling back to oldest-seen below if needed)
  const fullWindow = Math.max(1, cooldownWindow);
  const dedupedRecent: string[] = [];
  for (let i = Math.max(0, recentWordIds.length - fullWindow * 2); i < recentWordIds.length; i++) {
    const id = recentWordIds[i];
    const existingIdx = dedupedRecent.indexOf(id);
    if (existingIdx >= 0) dedupedRecent.splice(existingIdx, 1);
    dedupedRecent.push(id);
  }
  if (lastWordId) {
    const existingIdx = dedupedRecent.indexOf(lastWordId);
    if (existingIdx >= 0) dedupedRecent.splice(existingIdx, 1);
    dedupedRecent.push(lastWordId);
  }

  const activeWindow = dedupedRecent.slice(-fullWindow);
  const recentRank = new Map<string, number>();
  activeWindow.forEach((id, idx) => {
    recentRank.set(id, idx);
  });

  // 1. Prefer an item completely outside the cooldown window
  if (missedWordIds && missedWordIds.size > 0) {
    const missedNonRecentIdx = nextQueue.findIndex(
      (entry) => !recentRank.has(entry.item.id) && missedWordIds.has(entry.item.id)
    );
    if (missedNonRecentIdx > 0) {
      const [chosen] = nextQueue.splice(missedNonRecentIdx, 1);
      nextQueue.unshift(chosen);
      return nextQueue;
    }
  }

  const nonRecentIdx = nextQueue.findIndex((entry) => !recentRank.has(entry.item.id));
  if (nonRecentIdx >= 0) {
    if (nonRecentIdx > 0) {
      const [chosen] = nextQueue.splice(nonRecentIdx, 1);
      nextQueue.unshift(chosen);
    }
    return nextQueue;
  }

  // 2. Graceful fallback (set < cooldownWindow or only retries left): pick the oldest-seen item
  //    that is strictly different from `lastWordId`.
  let bestIdx = 0;
  let bestRank = Number.POSITIVE_INFINITY;
  for (let i = 0; i < nextQueue.length; i++) {
    const id = nextQueue[i].item.id;
    if (lastWordId && id === lastWordId) continue;
    const rank = recentRank.get(id) ?? -1;
    if (rank < bestRank) {
      bestRank = rank;
      bestIdx = i;
    }
  }
  if (bestIdx > 0) {
    const [chosen] = nextQueue.splice(bestIdx, 1);
    nextQueue.unshift(chosen);
  }

  return nextQueue;
}

/**
 * Selects up to `count` unique items for matching/pexeso rounds while prioritizing
 * items outside the `cooldownWindow` and ordering remaining ones oldest-seen-first.
 */
export function pickCooldownAwareItems(
  items: VocabItem[],
  recentWordIds: string[],
  count: number,
  cooldownWindow: number = WORD_COOLDOWN_WINDOW
): VocabItem[] {
  const unique = deduplicateVocabItems(items);
  if (unique.length <= count) return unique;

  const activeWindow = recentWordIds.slice(-Math.max(1, cooldownWindow));
  const recentRank = new Map<string, number>();
  activeWindow.forEach((id, idx) => {
    recentRank.set(id, idx);
  });

  const sorted = [...unique].sort((a, b) => {
    const ra = recentRank.get(a.id) ?? -1;
    const rb = recentRank.get(b.id) ?? -1;
    return ra - rb;
  });

  return sorted.slice(0, count);
}

/**
 * Splits deduplicated vocabulary items into matching rounds of up to `batchSize` unique pairs
 * without leaving a 1-item round or duplicating any pair on the board.
 */
export function buildMatchRounds(
  items: VocabItem[],
  batchSize: number = 4
): VocabItem[][] {
  const uniqueItems = deduplicateVocabItems(items);
  if (uniqueItems.length === 0) return [];
  if (uniqueItems.length <= batchSize) return [uniqueItems];

  const rounds: VocabItem[][] = [];
  let cursor = 0;
  while (cursor < uniqueItems.length) {
    const remaining = uniqueItems.length - cursor;
    if (remaining === batchSize + 1 && batchSize >= 2) {
      // Split e.g. 5 remaining into [3, 2] instead of [4, 1]
      rounds.push(uniqueItems.slice(cursor, cursor + (batchSize - 1)));
      cursor += batchSize - 1;
    } else {
      rounds.push(uniqueItems.slice(cursor, cursor + batchSize));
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
      mode === 'mixed' || mode === 'first_completion'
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

function deterministicHash(input: string, seedOffset: number = 0): number {
  let h = (2166136261 ^ seedOffset) >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function shuffleWithSeed<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed || 17;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Type A: Generates 5-6 Czech translation options (or matching translation choices)
 * for a foreign term, always including the exact target translation.
 */
export function buildTypeAOptions(
  targetItem: VocabItem,
  allItems: VocabItem[],
  seedOffset: number = 0,
  targetCount: number = 5
): string[] {
  const desiredCount = Math.min(6, Math.max(5, targetCount));
  const pool = allItems
    .filter(
      (i) =>
        i.id !== targetItem.id &&
        i.translation.trim().toLowerCase() !==
          targetItem.translation.trim().toLowerCase()
    )
    .map((i) => i.translation.trim());

  const uniqueDistractors = Array.from(new Set(pool));
  const fallbackDistractors = [
    'nové slovo',
    'otevřené okno',
    'rychlá cesta',
    'ranní cesta',
    'klidné místo',
    'malý dárek',
  ];

  let fbIdx = 0;
  while (uniqueDistractors.length < desiredCount - 1) {
    const candidate = fallbackDistractors[fbIdx % fallbackDistractors.length];
    fbIdx++;
    if (
      !uniqueDistractors.includes(candidate) &&
      candidate.toLowerCase() !== targetItem.translation.trim().toLowerCase()
    ) {
      uniqueDistractors.push(candidate);
    } else if (fbIdx > fallbackDistractors.length + 5) {
      uniqueDistractors.push(`možnost ${uniqueDistractors.length + 1}`);
    }
  }

  const chosen = [
    targetItem.translation.trim(),
    ...uniqueDistractors.slice(0, desiredCount - 1),
  ];
  return shuffleWithSeed(
    chosen,
    deterministicHash(targetItem.id + targetItem.term, seedOffset + 19)
  );
}

/**
 * Type B: Generates 3 orthographic variants of a foreign term
 * (1 exact spelling + 2 plausible close typo variants).
 */
export function buildSpellingDistractors(
  term: string,
  seedOffset: number = 0
): string[] {
  const clean = term.trim();
  const variants = new Set<string>([clean]);

  const makeSwapVariant = (str: string): string => {
    const chars = Array.from(str);
    for (let i = 1; i < chars.length - 1; i++) {
      if (
        /[a-záčďéěíňóřšťúůýžñáéíóúüàâçéèêëîïôùûü]/i.test(chars[i]) &&
        /[a-záčďéěíňóřšťúůýžñáéíóúüàâçéèêëîïôùûü]/i.test(chars[i + 1]) &&
        chars[i].toLowerCase() !== chars[i + 1].toLowerCase()
      ) {
        const copy = [...chars];
        const tmp = copy[i];
        copy[i] = copy[i + 1];
        copy[i + 1] = tmp;
        return copy.join('');
      }
    }
    return `${str}s`;
  };

  const makeVowelOrDoubleVariant = (str: string): string => {
    const replacements: Array<[RegExp, string]> = [
      [/á/i, 'a'],
      [/é/i, 'e'],
      [/í/i, 'i'],
      [/ó/i, 'o'],
      [/ú/i, 'u'],
      [/e([a-z])/i, 'a$1'],
      [/a([a-z])/i, 'e$1'],
      [/o([a-z])/i, 'u$1'],
      [/i([a-z])/i, 'e$1'],
    ];
    for (const [pattern, rep] of replacements) {
      if (pattern.test(str)) {
        const candidate = str.replace(pattern, rep);
        if (candidate !== str) return candidate;
      }
    }
    if (str.length >= 3) {
      return `${str.slice(0, -1)}${str[str.length - 1]}${str[str.length - 1]}`;
    }
    return `${str}e`;
  };

  const makeDropOrAddLetterVariant = (str: string): string => {
    const chars = Array.from(str);
    for (let i = chars.length - 2; i >= 1; i--) {
      if (chars[i] !== ' ') {
        return [...chars.slice(0, i), ...chars.slice(i + 1)].join('');
      }
    }
    return `${str}a`;
  };

  const candidates = [
    makeSwapVariant(clean),
    makeVowelOrDoubleVariant(clean),
    makeDropOrAddLetterVariant(clean),
    `${clean}e`,
    `a${clean}`,
  ];

  for (const c of candidates) {
    if (variants.size >= 3) break;
    if (c.trim() && c.trim().toLowerCase() !== clean.toLowerCase()) {
      variants.add(c.trim());
    }
  }

  let pad = 1;
  while (variants.size < 3) {
    variants.add(`${clean}${pad === 1 ? 'n' : 'r'}`);
    pad++;
  }

  return shuffleWithSeed(
    Array.from(variants).slice(0, 3),
    deterministicHash(clean, seedOffset + 41)
  );
}

export interface MissingLettersSlot {
  index: number;
  expectedChar: string;
  isBlank: boolean;
}

export interface MissingLettersPuzzle {
  term: string;
  slots: MissingLettersSlot[];
  blankIndices: number[];
  letterBank: Array<{ id: string; char: string }>;
}

/**
 * Type E: Builds a fill-in-the-missing-letters puzzle for a foreign term.
 * Example: "la moneda" -> "la _o_ed_" with tappable letter buttons.
 */
export function buildMissingLettersPuzzle(
  term: string,
  seedOffset: number = 0
): MissingLettersPuzzle {
  const clean = term.trim().replace(/\s+/g, ' ');
  const chars = Array.from(clean);
  const letterIndices: number[] = [];

  chars.forEach((ch, idx) => {
    if (ch !== ' ' && /[a-záéíóúüñàâçèêëîïôùûáčďéěíňóřšťúůýžA-Z]/i.test(ch)) {
      letterIndices.push(idx);
    }
  });

  const targetBlankCount = Math.min(
    Math.max(1, Math.round(letterIndices.length * 0.42)),
    Math.max(1, letterIndices.length - 1),
    5
  );

  // Keep the very first letter visible when word length >= 3 so hints feel fair
  const candidatePool =
    letterIndices.length >= 3 ? letterIndices.slice(1) : letterIndices;

  const chosenBlankSet = new Set<number>(
    shuffleWithSeed(
      candidatePool,
      deterministicHash(clean, seedOffset + 73)
    ).slice(0, targetBlankCount)
  );

  const blankIndices = letterIndices.filter((idx) => chosenBlankSet.has(idx));
  const slots: MissingLettersSlot[] = chars.map((ch, idx) => ({
    index: idx,
    expectedChar: ch,
    isBlank: chosenBlankSet.has(idx),
  }));

  const requiredLetters = blankIndices.map((idx, pos) => ({
    id: `req-${idx}-${pos}-${chars[idx]}`,
    char: chars[idx].toLowerCase(),
  }));

  const distractorAlphabet = ['a', 'e', 'o', 's', 'r', 'n', 'l', 't', 'i', 'd'];
  const usedChars = new Set(requiredLetters.map((r) => r.char));
  const distractors: Array<{ id: string; char: string }> = [];
  for (const ch of shuffleWithSeed(
    distractorAlphabet,
    deterministicHash(clean, seedOffset + 97)
  )) {
    if (distractors.length >= 3) break;
    if (!usedChars.has(ch)) {
      distractors.push({ id: `dist-${ch}-${distractors.length}`, char: ch });
    }
  }

  const letterBank = shuffleWithSeed(
    [...requiredLetters, ...distractors],
    deterministicHash(clean, seedOffset + 131)
  );

  return {
    term: clean,
    slots,
    blankIndices,
    letterBank,
  };
}

export type VisualAssetId =
  | 'coffee'
  | 'water'
  | 'bread'
  | 'table'
  | 'menu'
  | 'coin'
  | 'train'
  | 'turn_left'
  | 'bus_stop'
  | 'map'
  | 'sun'
  | 'moon'
  | 'house'
  | 'book'
  | 'clock'
  | 'sunrise'
  | 'idea'
  | 'language'
  | 'library'
  | 'travel'
  | 'key'
  | 'statue'
  | 'apple'
  | 'cat'
  | 'dog'
  | 'tree'
  | 'car'
  | 'plane'
  | 'mountain'
  | 'heart'
  | 'country'
  | 'default_card';

export interface VisualPromptCue {
  assetId: VisualAssetId;
  emoji: string;
  categoryLabelCs: string;
  categoryLabelEn: string;
  hasConcreteVisual: boolean;
}

const VISUAL_CUE_RULES: Array<{
  keywords: string[];
  assetId: VisualAssetId;
  emoji: string;
  categoryLabelCs: string;
  categoryLabelEn: string;
}> = [
  { keywords: ['café', 'coffee', 'káva', 'kaffee', 'caffè'], assetId: 'coffee', emoji: '☕', categoryLabelCs: 'Nápoj', categoryLabelEn: 'Drink' },
  { keywords: ['agua', 'water', 'voda', 'eau', 'wasser', 'acqua'], assetId: 'water', emoji: '💧', categoryLabelCs: 'Voda', categoryLabelEn: 'Water' },
  { keywords: ['pan ', 'el pan', 'bread', 'chléb', 'chleb', 'pain', 'brot', 'pane'], assetId: 'bread', emoji: '🥖', categoryLabelCs: 'Pečivo', categoryLabelEn: 'Bread' },
  { keywords: ['mesa', 'table', 'stůl', 'tisch', 'tavolo'], assetId: 'table', emoji: '🪑', categoryLabelCs: 'Nábytek', categoryLabelEn: 'Table' },
  { keywords: ['menú', 'menu', 'jídelní lístek'], assetId: 'menu', emoji: '🍽️', categoryLabelCs: 'Jídelní lístek', categoryLabelEn: 'Menu' },
  { keywords: ['cuenta', 'bill', 'účet', 'moneda', 'mince', 'coin', 'münze', 'moneta'], assetId: 'coin', emoji: '🪙', categoryLabelCs: 'Platba a mince', categoryLabelEn: 'Coin & Bill' },
  { keywords: ['tren', 'train', 'vlak', 'billet', 'lístek', 'jízdenka', 'bahn', 'zug', 'treno'], assetId: 'train', emoji: '🚆', categoryLabelCs: 'Vlak a jízdenka', categoryLabelEn: 'Train & Ticket' },
  { keywords: ['izquierda', 'left', 'doleva', 'links', 'gauche', 'sinistra'], assetId: 'turn_left', emoji: '⬅️', categoryLabelCs: 'Směr vlevo', categoryLabelEn: 'Turn Left' },
  { keywords: ['parada', 'arrêt', 'stop', 'zastávka', 'haltestelle', 'fermata'], assetId: 'bus_stop', emoji: '🚏', categoryLabelCs: 'Zastávka', categoryLabelEn: 'Transit Stop' },
  { keywords: ['mapa', 'plan', 'map', 'karte', 'mappa'], assetId: 'map', emoji: '🗺️', categoryLabelCs: 'Mapa města', categoryLabelEn: 'City Map' },
  { keywords: ['sol', 'sun', 'slunce', 'sonne', 'sole', 'soleil'], assetId: 'sun', emoji: '☀️', categoryLabelCs: 'Slunce', categoryLabelEn: 'Sun' },
  { keywords: ['luna', 'moon', 'měsíc', 'mond', 'lune'], assetId: 'moon', emoji: '🌙', categoryLabelCs: 'Měsíc', categoryLabelEn: 'Moon' },
  { keywords: ['casa', 'house', 'dům', 'maison', 'haus'], assetId: 'house', emoji: '🏠', categoryLabelCs: 'Dům', categoryLabelEn: 'House' },
  { keywords: ['libro', 'book', 'kniha', 'buch', 'livre', 'notas', 'notes', 'poznámky'], assetId: 'book', emoji: '📖', categoryLabelCs: 'Kniha a poznámky', categoryLabelEn: 'Book & Notes' },
  { keywords: ['descanso', 'break', 'přestávka', 'pause', 'pausa'], assetId: 'clock', emoji: '⏱️', categoryLabelCs: 'Čas a pauza', categoryLabelEn: 'Time & Break' },
  { keywords: ['temprano', 'early', 'brzy', 'llegar', 'früh', 'presto'], assetId: 'sunrise', emoji: '🌅', categoryLabelCs: 'Ráno a příchod', categoryLabelEn: 'Morning' },
  { keywords: ['recordar', 'remember', 'pamatovat', 'explicar', 'explain', 'preparar', 'prepare', 'vysvětlit', 'připravit'], assetId: 'idea', emoji: '💡', categoryLabelCs: 'Myšlenka a akce', categoryLabelEn: 'Thought & Action' },
  { keywords: ['lengua', 'jazyk', 'language', 'sprache', 'lingua'], assetId: 'language', emoji: '🗣️', categoryLabelCs: 'Jazyk', categoryLabelEn: 'Language' },
  { keywords: ['biblioteca', 'library', 'knihovna', 'bibliothek'], assetId: 'library', emoji: '📚', categoryLabelCs: 'Knihovna', categoryLabelEn: 'Library' },
  { keywords: ['viajar', 'travel', 'cestovat', 'reise', 'viaggiare'], assetId: 'travel', emoji: '🧳', categoryLabelCs: 'Cestování', categoryLabelEn: 'Travel' },
  { keywords: ['llave', 'key', 'klíč', 'schlüssel', 'chiave', 'clé'], assetId: 'key', emoji: '🔑', categoryLabelCs: 'Klíč', categoryLabelEn: 'Key' },
  { keywords: ['statua', 'statue', 'socha', 'david', 'scultura', 'monument'], assetId: 'statue', emoji: '🗿', categoryLabelCs: 'Socha a památka', categoryLabelEn: 'Statue' },
  { keywords: ['manzana', 'apple', 'jablko', 'apfel', 'mela', 'pomme'], assetId: 'apple', emoji: '🍎', categoryLabelCs: 'Ovoce', categoryLabelEn: 'Apple' },
  { keywords: ['gato', 'cat', 'kočka', 'katze', 'gatto', 'chat'], assetId: 'cat', emoji: '🐱', categoryLabelCs: 'Kočka', categoryLabelEn: 'Cat' },
  { keywords: ['perro', 'dog', 'pes', 'hund', 'cane', 'chien'], assetId: 'dog', emoji: '🐶', categoryLabelCs: 'Pes', categoryLabelEn: 'Dog' },
  { keywords: ['árbol', 'tree', 'strom', 'baum', 'albero', 'arbre'], assetId: 'tree', emoji: '🌳', categoryLabelCs: 'Strom', categoryLabelEn: 'Tree' },
  { keywords: ['coche', 'auto', 'car', 'voiture', 'macchina'], assetId: 'car', emoji: '🚗', categoryLabelCs: 'Auto', categoryLabelEn: 'Car' },
  { keywords: ['avión', 'plane', 'letadlo', 'flugzeug', 'aereo'], assetId: 'plane', emoji: '✈️', categoryLabelCs: 'Letadlo', categoryLabelEn: 'Airplane' },
  { keywords: ['montaña', 'mountain', 'hora', 'berg', 'montagna'], assetId: 'mountain', emoji: '⛰️', categoryLabelCs: 'Hora', categoryLabelEn: 'Mountain' },
  { keywords: ['corazón', 'heart', 'srdce', 'herz', 'cuore', 'cœur'], assetId: 'heart', emoji: '❤️', categoryLabelCs: 'Srdce', categoryLabelEn: 'Heart' },
  { keywords: ['país', 'country', 'země', 'stát', 'land', 'paese', 'pays'], assetId: 'country', emoji: '🌍', categoryLabelCs: 'Země a stát', categoryLabelEn: 'Country' },
];

const visualCueCache = new Map<string, VisualPromptCue>();

/**
 * Type F: Resolves and caches a crisp visual illustration asset + category label from item term/translation.
 */
export function resolveVisualPromptCue(
  term: string,
  translation: string
): VisualPromptCue {
  const cacheKey = `${term.trim().toLowerCase()}||${translation.trim().toLowerCase()}`;
  const cached = visualCueCache.get(cacheKey);
  if (cached) return cached;

  const haystack = ` ${term} ${translation} `.toLowerCase();
  for (const rule of VISUAL_CUE_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      const matched: VisualPromptCue = {
        assetId: rule.assetId,
        emoji: rule.emoji,
        categoryLabelCs: rule.categoryLabelCs,
        categoryLabelEn: rule.categoryLabelEn,
        hasConcreteVisual: true,
      };
      visualCueCache.set(cacheKey, matched);
      return matched;
    }
  }

  const fallbackCue: VisualPromptCue = {
    assetId: 'default_card',
    emoji: '📘',
    categoryLabelCs: 'Slovní zásoba',
    categoryLabelEn: 'Vocabulary',
    hasConcreteVisual: false,
  };
  visualCueCache.set(cacheKey, fallbackCue);
  return fallbackCue;
}

const TARGET_LANG_INSTRUCTION_MAP: Record<
  string,
  { cs: string; en: string; csName: string; enName: string }
> = {
  'it-IT': {
    cs: 'Napiš slovíčko italsky:',
    en: 'Write the word in Italian:',
    csName: 'italština',
    enName: 'Italian',
  },
  'es-ES': {
    cs: 'Napiš slovíčko španělsky:',
    en: 'Write the word in Spanish:',
    csName: 'španělština',
    enName: 'Spanish',
  },
  'es-MX': {
    cs: 'Napiš slovíčko španělsky:',
    en: 'Write the word in Spanish:',
    csName: 'španělština',
    enName: 'Spanish',
  },
  'de-DE': {
    cs: 'Napiš slovíčko německy:',
    en: 'Write the word in German:',
    csName: 'němčina',
    enName: 'German',
  },
  'fr-FR': {
    cs: 'Napiš slovíčko francouzsky:',
    en: 'Write the word in French:',
    csName: 'francouzština',
    enName: 'French',
  },
  'en-US': {
    cs: 'Napiš slovíčko anglicky:',
    en: 'Write the word in English:',
    csName: 'angličtina',
    enName: 'English',
  },
  'en-GB': {
    cs: 'Napiš slovíčko anglicky:',
    en: 'Write the word in English:',
    csName: 'angličtina',
    enName: 'English',
  },
  'ru-RU': {
    cs: 'Napiš slovíčko rusky:',
    en: 'Write the word in Russian:',
    csName: 'ruština',
    enName: 'Russian',
  },
  'pl-PL': {
    cs: 'Napiš slovíčko polsky:',
    en: 'Write the word in Polish:',
    csName: 'polština',
    enName: 'Polish',
  },
  'cs-CZ': {
    cs: 'Napiš slovíčko česky:',
    en: 'Write the word in Czech:',
    csName: 'čeština',
    enName: 'Czech',
  },
};

/**
 * Generates an explicit target-language prompt instruction for Image Recognition ("Poznávání obrázků")
 * derived dynamically from the study set's target language.
 */
export function getTargetLanguagePromptInstruction(
  targetLang: string,
  uiLang: AppLanguage = 'cs'
): { label: string; languageName: string; bcp47: string } {
  const bcp47 = normalizeBcp47Lang(targetLang);
  const exact = TARGET_LANG_INSTRUCTION_MAP[bcp47];
  if (exact) {
    return {
      label: uiLang === 'cs' ? exact.cs : exact.en,
      languageName: uiLang === 'cs' ? exact.csName : exact.enName,
      bcp47,
    };
  }
  const baseMatch = Object.entries(TARGET_LANG_INSTRUCTION_MAP).find(([code]) =>
    code.startsWith(`${bcp47.split('-')[0]}-`)
  )?.[1];
  if (baseMatch) {
    return {
      label: uiLang === 'cs' ? baseMatch.cs : baseMatch.en,
      languageName: uiLang === 'cs' ? baseMatch.csName : baseMatch.enName,
      bcp47,
    };
  }
  return {
    label: uiLang === 'cs' ? `Napiš slovíčko (${bcp47}):` : `Write the word (${bcp47}):`,
    languageName: bcp47,
    bcp47,
  };
}

export interface CheckpointStatus {
  percent: number;
  reached25: boolean;
  reached50: boolean;
  reached100: boolean;
  currentCheckpoint: 0 | 25 | 50 | 100;
}

/**
 * Computes exact completion percentage and explicit 25% / 50% / 100% milestone checkpoints
 * without premature rounding-up (100% is strictly reached only when masteredCount >= totalItems).
 */
export function computeCheckpointStatus(
  masteredCount: number,
  totalItems: number
): CheckpointStatus {
  if (totalItems <= 0) {
    return {
      percent: 0,
      reached25: false,
      reached50: false,
      reached100: false,
      currentCheckpoint: 0,
    };
  }
  const safeMastered = Math.max(0, Math.min(totalItems, Math.floor(masteredCount)));
  const reached100 = safeMastered >= totalItems;
  const reached50 = safeMastered * 2 >= totalItems;
  const reached25 = safeMastered * 4 >= totalItems;
  const percent = reached100
    ? 100
    : Math.min(99, Math.floor((safeMastered / totalItems) * 100));

  const currentCheckpoint: 0 | 25 | 50 | 100 = reached100
    ? 100
    : reached50
      ? 50
      : reached25
        ? 25
        : 0;

  return {
    percent,
    reached25,
    reached50,
    reached100,
    currentCheckpoint,
  };
}

/**
 * Resolves the starting step count when resuming an unfinished lesson:
 * - Strictly applies ONLY to unfinished lessons (`isUnfinishedLesson && !isLessonCompleted`).
 * - Returns the exact 50% checkpoint step count if the learner has already reached/crossed 50%.
 * - Otherwise returns 0 (start from the beginning, 0%).
 * - QuickGames, completed lessons ("K procvičování"), and virtual drills always return 0.
 */
export function resolveUnfinishedLessonResumeSteps(params: {
  isUnfinishedLesson: boolean;
  initialMasteredCount: number;
  sessionTargetSteps: number;
  isLessonCompleted?: boolean;
}): number {
  const {
    isUnfinishedLesson,
    initialMasteredCount,
    sessionTargetSteps,
    isLessonCompleted = false,
  } = params;

  if (!isUnfinishedLesson || isLessonCompleted || sessionTargetSteps <= 1) {
    return 0;
  }

  const clamped = Math.max(0, Math.floor(initialMasteredCount));
  if (clamped <= 0) {
    return 0;
  }

  const status = computeCheckpointStatus(clamped, sessionTargetSteps);
  if (!status.reached50) {
    return 0;
  }

  const checkpoint50Steps = Math.ceil(sessionTargetSteps / 2);
  return checkpoint50Steps < sessionTargetSteps ? checkpoint50Steps : 0;
}

/**
 * Computes the 3-state hexagon mastery status for a vocabulary package:
 * - 'unstarted' (gray)
 * - 'in_progress' (amber/violet — partial checkpoints 1%..99%)
 * - 'completed' (3 green check hexagons + "Splněno" — strictly requires full mastery of all items)
 */
export function getPackageMasteryState(
  completedSessions: number,
  masteredItems: number,
  _bestAccuracy: number,
  totalItems: number
): 'unstarted' | 'in_progress' | 'completed' {
  if (completedSessions <= 0 && masteredItems <= 0) {
    return 'unstarted';
  }
  if (
    completedSessions >= 1 &&
    (totalItems === 0 || masteredItems >= totalItems)
  ) {
    return 'completed';
  }
  return 'in_progress';
}

const DAILY_POINTS_STORAGE_PREFIX = 'lexiflow_daily_pts_';

export function getTodayPointsKey(userId: string, isoDate: string): string {
  return `${DAILY_POINTS_STORAGE_PREFIX}${userId}_${isoDate}`;
}

export function readTodayPoints(userId: string, isoDate: string): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(getTodayPointsKey(userId, isoDate));
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function addTodayPoints(userId: string, delta: number, isoDate: string): number {
  const safeDelta = Math.max(0, Math.round(delta));
  const next = readTodayPoints(userId, isoDate) + safeDelta;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getTodayPointsKey(userId, isoDate), String(next));
    }
  } catch {
    // Ignore storage errors
  }
  return next;
}

