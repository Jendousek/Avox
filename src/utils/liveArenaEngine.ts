import type {
  Classroom,
  LiveAnswerRecord,
  LivePlayer,
  LiveQuestionPrivate,
  LiveQuestionPublic,
  LiveQuestionType,
  LiveReviewWord,
  LiveSessionSettings,
  Profile,
  VocabItem,
  VocabPackage,
} from '../types';
import {
  deduplicateVocabItems,
  evaluateTranslation,
  isSafeImageUrl,
  normalizeAnswer,
  shuffleFisherYates,
} from './learningEngine';
import { isOwnerEmail } from './roles';
import { resolveTtsPayload } from './sound';

export interface LiveOptionTheme {
  index: number;
  shape: '▲' | '◆' | '●' | '■';
  label: string;
  tileClass: string;
  chipClass: string;
  barClass: string;
}

export const LIVE_OPTION_THEMES: readonly LiveOptionTheme[] = [
  {
    index: 0,
    shape: '▲',
    label: 'A',
    tileClass:
      'bg-[#0e3b2c] hover:bg-[#134e3a] border-[#0a2a1f] text-white shadow-[0_5px_0_0_#082118]',
    chipClass: 'bg-[#0e3b2c] text-white border-[#0a2a1f]',
    barClass: 'bg-[#15803d]',
  },
  {
    index: 1,
    shape: '◆',
    label: 'B',
    tileClass:
      'bg-[#5b21b6] hover:bg-[#6d28d9] border-[#4c1d95] text-white shadow-[0_5px_0_0_#3b0764]',
    chipClass: 'bg-[#5b21b6] text-white border-[#4c1d95]',
    barClass: 'bg-[#7c3aed]',
  },
  {
    index: 2,
    shape: '●',
    label: 'C',
    tileClass:
      'bg-[#047857] hover:bg-[#059669] border-[#065f46] text-white shadow-[0_5px_0_0_#064e3b]',
    chipClass: 'bg-[#047857] text-white border-[#065f46]',
    barClass: 'bg-[#10b981]',
  },
  {
    index: 3,
    shape: '■',
    label: 'D',
    tileClass:
      'bg-[#b45309] hover:bg-[#d97706] border-[#92400e] text-white shadow-[0_5px_0_0_#78350f]',
    chipClass: 'bg-[#b45309] text-white border-[#92400e]',
    barClass: 'bg-[#d97706]',
  },
] as const;

export const LIVE_QUESTION_COUNT_PRESETS = [5, 10, 15, 20, 25, 30] as const;

export function resolveEffectiveLiveQuestionCount(
  questionLimit: number,
  availableWordCount: number
): number {
  const safeAvailable = Math.max(0, Math.floor(availableWordCount));
  if (safeAvailable === 0) return 0;
  if (questionLimit <= 0) return safeAvailable;
  return Math.max(1, Math.min(Math.floor(questionLimit), safeAvailable));
}

export const DEFAULT_LIVE_SETTINGS: LiveSessionSettings = {
  timerSeconds: 15,
  introSeconds: 3,
  questionCount: 10,
  enabledTypes: [
    'choice_translation',
    'choice_reverse',
    'audio_choice',
    'image_choice',
  ],
  allowLateJoin: true,
  autoPlayAudio: true,
  diacriticsLenient: true,
};

export function sanitizeLiveSettings(
  partial?: Partial<LiveSessionSettings> | null,
  maxItems?: number
): LiveSessionSettings {
  const timerSeconds = Math.max(
    5,
    Math.min(60, Math.round(Number(partial?.timerSeconds) || DEFAULT_LIVE_SETTINGS.timerSeconds))
  );
  const introSeconds = Math.max(
    1,
    Math.min(8, Math.round(Number(partial?.introSeconds) || DEFAULT_LIVE_SETTINGS.introSeconds))
  );
  const rawCount = Math.round(Number(partial?.questionCount) || DEFAULT_LIVE_SETTINGS.questionCount);
  const upperCount = maxItems && maxItems > 0 ? Math.max(maxItems, 50) : 50;
  const questionCount = Math.max(1, Math.min(upperCount, rawCount));

  const validTypes: LiveQuestionType[] = [
    'choice_translation',
    'choice_reverse',
    'audio_choice',
    'image_choice',
    'quick_type',
  ];
  const requested = Array.isArray(partial?.enabledTypes)
    ? partial.enabledTypes.filter((t): t is LiveQuestionType => validTypes.includes(t))
    : DEFAULT_LIVE_SETTINGS.enabledTypes;

  return {
    timerSeconds,
    introSeconds,
    questionCount,
    enabledTypes: requested.length > 0 ? Array.from(new Set(requested)) : ['choice_translation'],
    allowLateJoin: partial?.allowLateJoin ?? DEFAULT_LIVE_SETTINGS.allowLateJoin,
    autoPlayAudio: partial?.autoPlayAudio ?? DEFAULT_LIVE_SETTINGS.autoPlayAudio,
    diacriticsLenient: partial?.diacriticsLenient ?? DEFAULT_LIVE_SETTINGS.diacriticsLenient,
  };
}

export function canHostLivePackage(
  user: Pick<Profile, 'id' | 'email' | 'role'> | null | undefined,
  pkg: Pick<VocabPackage, 'id' | 'teacherId' | 'classId'> | null | undefined,
  cls?: Pick<Classroom, 'id' | 'teacherId'> | null
): boolean {
  if (!user || !pkg) return false;
  if (isOwnerEmail(user.email) || user.role === 'owner' || user.role === 'teacher') {
    return true;
  }
  if (pkg.teacherId === user.id) return true;
  if (cls && cls.teacherId === user.id) return true;
  return false;
}

export function generateLivePin(
  existingActivePins: ReadonlySet<string> = new Set(),
  rng: () => number = Math.random
): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    const pin = String(Math.floor(100000 + rng() * 900000));
    if (!existingActivePins.has(pin)) {
      return pin;
    }
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function toPublicLiveQuestion(q: LiveQuestionPrivate): LiveQuestionPublic {
  return {
    index: q.index,
    vocabItemId: q.vocabItemId,
    type: q.type,
    promptText: q.promptText,
    promptSubtext: q.promptSubtext,
    ttsText: q.ttsText,
    ttsLang: q.ttsLang,
    imageUrl: q.imageUrl,
    options: [...q.options],
    optionCount: q.optionCount,
  };
}

function buildSmartDistractors(
  targetItem: VocabItem,
  siblingPool: VocabItem[],
  field: 'term' | 'translation',
  rng: () => number
): string[] {
  const targetValue = (field === 'term' ? targetItem.term : targetItem.translation).trim();
  const normTarget = normalizeAnswer(targetValue, true);
  const targetWords = targetValue.split(/\s+/).filter(Boolean).length;

  const seenNormalized = new Set<string>([normTarget]);
  const candidates: Array<{ value: string; penalty: number; tie: number }> = [];

  for (const sib of siblingPool) {
    if (sib.id === targetItem.id) continue;
    const rawVal = (field === 'term' ? sib.term : sib.translation).trim();
    if (!rawVal) continue;
    const norm = normalizeAnswer(rawVal, true);
    if (!norm || seenNormalized.has(norm)) continue;
    seenNormalized.add(norm);

    const words = rawVal.split(/\s+/).filter(Boolean).length;
    const wordDiff = Math.abs(words - targetWords);
    const lenDiff = Math.abs(rawVal.length - targetValue.length);
    const penalty = wordDiff * 25 + lenDiff;
    candidates.push({ value: rawVal, penalty, tie: rng() });
  }

  candidates.sort((a, b) => a.penalty - b.penalty || a.tie - b.tie);
  return candidates.slice(0, 3).map((c) => c.value);
}

function pickTypeForItem(
  item: VocabItem,
  enabledTypes: LiveQuestionType[],
  uniqueCount: number,
  index: number
): LiveQuestionType {
  // Single-word sets cannot form multiple-choice from sibling words without inventing bogus distractors
  if (uniqueCount < 2) {
    return 'quick_type';
  }

  const hasImage = isSafeImageUrl(item.imageUrl);
  const eligible = enabledTypes.filter((t) => {
    if (t === 'image_choice') return hasImage;
    return true;
  });

  if (eligible.length === 0) {
    return 'choice_translation';
  }

  // Rotate evenly across eligible modes; prioritize image_choice periodically when item has a safe image
  if (hasImage && eligible.includes('image_choice') && index % 4 === 2) {
    return 'image_choice';
  }

  return eligible[index % eligible.length];
}

/**
 * Generates an ordered deck of Live Arena questions with:
 * - No empty sets (returns [] for 0 items)
 * - Full-set coverage before any item repeats
 * - Strict zero back-to-back word repetition when unique.length >= 2
 * - Smart sibling distractors with zero duplicates
 * - image_choice strictly gated on isSafeImageUrl(item.imageUrl)
 * - Foreign-language TTS strictly using resolveTtsPayload(item, targetLang)
 */
export function buildLiveQuestionDeck(
  items: VocabItem[],
  targetLang: string,
  settings: LiveSessionSettings,
  rng: () => number = Math.random
): LiveQuestionPrivate[] {
  const unique = deduplicateVocabItems(items);
  if (unique.length === 0) return [];

  const maxDeckLimit = Math.max(50, unique.length);
  const desiredCount = Math.max(
    1,
    Math.min(maxDeckLimit, Math.round(settings.questionCount || unique.length))
  );
  const schedule: VocabItem[] = [];

  while (schedule.length < desiredCount) {
    let pass = shuffleFisherYates(unique, rng);
    if (schedule.length > 0 && unique.length >= 2) {
      const prevId = schedule[schedule.length - 1].id;
      if (pass[0].id === prevId) {
        const swapIdx = 1 + Math.floor(rng() * (pass.length - 1));
        const tmp = pass[0];
        pass[0] = pass[swapIdx];
        pass[swapIdx] = tmp;
      }
    }
    const needed = desiredCount - schedule.length;
    schedule.push(...pass.slice(0, needed));
  }

  return schedule.map((item, idx) => {
    const qType = pickTypeForItem(item, settings.enabledTypes, unique.length, idx);
    const tts = resolveTtsPayload(item, targetLang);
    const safeImage = isSafeImageUrl(item.imageUrl) ? item.imageUrl!.trim() : null;

    if (qType === 'quick_type') {
      return {
        index: idx,
        vocabItemId: item.id,
        type: 'quick_type',
        promptText: item.translation.trim(),
        promptSubtext: '',
        ttsText: tts.text,
        ttsLang: tts.lang,
        imageUrl: null,
        options: [],
        optionCount: 0,
        correctIndex: null,
        correctText: item.term.trim(),
        term: item.term.trim(),
        translation: item.translation.trim(),
        exampleSentence: item.exampleSentence?.trim() || '',
      };
    }

    const askForeignOptions = qType === 'choice_reverse' || qType === 'image_choice';
    const answerField: 'term' | 'translation' = askForeignOptions ? 'term' : 'translation';
    const correctText = (askForeignOptions ? item.term : item.translation).trim();
    const distractors = buildSmartDistractors(item, unique, answerField, rng);
    const rawOptions = shuffleFisherYates([correctText, ...distractors], rng);
    const correctIndex = rawOptions.findIndex(
      (opt) => normalizeAnswer(opt, false) === normalizeAnswer(correctText, false)
    );

    let promptText = item.term.trim();
    if (qType === 'choice_reverse') {
      promptText = item.translation.trim();
    } else if (qType === 'audio_choice') {
      promptText = '';
    } else if (qType === 'image_choice') {
      promptText = '';
    }

    return {
      index: idx,
      vocabItemId: item.id,
      type: qType,
      promptText,
      promptSubtext: '',
      ttsText: tts.text,
      ttsLang: tts.lang,
      imageUrl: qType === 'image_choice' ? safeImage : null,
      options: rawOptions,
      optionCount: rawOptions.length,
      correctIndex: correctIndex >= 0 ? correctIndex : 0,
      correctText,
      term: item.term.trim(),
      translation: item.translation.trim(),
      exampleSentence: item.exampleSentence?.trim() || '',
    };
  });
}

export function shouldAutoPlayPromptAudio(
  question: Pick<LiveQuestionPublic, 'type'> | null | undefined,
  autoPlayAudio: boolean
): boolean {
  if (!question) return false;
  if (question.type === 'audio_choice') return true;
  if (!autoPlayAudio) return false;
  // Never spoil foreign-word answer via TTS on reverse/image/quick_type before players respond
  return question.type === 'choice_translation';
}

export interface LiveAnswerEvaluation {
  isCorrect: boolean;
  pointsAwarded: number;
  nextStreak: number;
  streakBonus: number;
  clampedElapsedMs: number;
}

/**
 * Evaluates a submitted answer and computes speed-scaled base points (500..1000)
 * plus a clean Answer Streak bonus (min(streak - 1, 5) * 100).
 * Wrong or missing answers award 0 points and reset streak to 0.
 */
export function evaluateLiveAnswer(params: {
  question: LiveQuestionPrivate;
  optionIndex: number | null;
  text: string | null;
  elapsedMs: number;
  timerSeconds: number;
  currentStreak: number;
  diacriticsLenient?: boolean;
}): LiveAnswerEvaluation {
  const {
    question,
    optionIndex,
    text,
    elapsedMs,
    timerSeconds,
    currentStreak,
    diacriticsLenient = true,
  } = params;

  const durationMs = Math.max(1000, Math.round(timerSeconds * 1000));
  const clampedElapsedMs = Math.max(0, Math.min(durationMs, Math.round(elapsedMs)));
  const remainingMs = Math.max(0, durationMs - clampedElapsedMs);

  let isCorrect = false;
  if (question.type === 'quick_type') {
    const check = evaluateTranslation(
      text ?? '',
      question.correctText,
      diacriticsLenient
    );
    isCorrect = check.isCorrect;
  } else {
    isCorrect =
      optionIndex !== null &&
      optionIndex !== undefined &&
      question.correctIndex !== null &&
      optionIndex === question.correctIndex;
  }

  if (!isCorrect) {
    return {
      isCorrect: false,
      pointsAwarded: 0,
      nextStreak: 0,
      streakBonus: 0,
      clampedElapsedMs,
    };
  }

  const speedRatio = Math.min(1, Math.max(0, remainingMs / durationMs));
  const basePoints = Math.round(500 + 500 * speedRatio);
  const nextStreak = Math.max(0, currentStreak) + 1;
  const streakBonus = Math.min(5, Math.max(0, nextStreak - 1)) * 100;

  return {
    isCorrect: true,
    pointsAwarded: basePoints + streakBonus,
    nextStreak,
    streakBonus,
    clampedElapsedMs,
  };
}

/**
 * Deterministic scoreboard sort:
 * score DESC -> correctCount DESC -> totalResponseMs ASC -> joinedAt ASC -> nickname ASC -> id ASC
 */
export function sortLiveStandings(
  players: readonly LivePlayer[],
  options: { includeKicked?: boolean } = {}
): LivePlayer[] {
  const filtered = options.includeKicked
    ? [...players]
    : players.filter((p) => !p.isKicked);

  return filtered.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (a.totalResponseMs !== b.totalResponseMs) return a.totalResponseMs - b.totalResponseMs;
    if (a.joinedAt !== b.joinedAt) return a.joinedAt.localeCompare(b.joinedAt);
    const nickCmp = a.nickname.localeCompare(b.nickname);
    if (nickCmp !== 0) return nickCmp;
    return a.id.localeCompare(b.id);
  });
}

export function computeOptionDistribution(
  optionCount: number,
  answers: readonly LiveAnswerRecord[],
  questionIndex: number
): number[] {
  const counts = Array.from({ length: Math.max(0, optionCount) }, () => 0);
  for (const ans of answers) {
    if (ans.questionIndex !== questionIndex) continue;
    if (
      typeof ans.submittedOptionIndex === 'number' &&
      ans.submittedOptionIndex >= 0 &&
      ans.submittedOptionIndex < counts.length
    ) {
      counts[ans.submittedOptionIndex] += 1;
    }
  }
  return counts;
}

export function buildWordsToReview(
  questions: readonly Pick<
    LiveQuestionPrivate,
    'vocabItemId' | 'term' | 'translation' | 'exampleSentence' | 'imageUrl'
  >[],
  answers: readonly LiveAnswerRecord[],
  playerId?: string
): LiveReviewWord[] {
  const byVocabId = new Map<string, LiveReviewWord>();
  const questionVocabMeta = new Map<
    string,
    Pick<LiveQuestionPrivate, 'vocabItemId' | 'term' | 'translation' | 'exampleSentence' | 'imageUrl'>
  >();

  for (const q of questions) {
    if (!questionVocabMeta.has(q.vocabItemId)) {
      questionVocabMeta.set(q.vocabItemId, q);
    }
  }

  for (const ans of answers) {
    if (playerId && ans.playerId !== playerId) continue;
    const meta = questionVocabMeta.get(ans.vocabItemId);
    if (!meta) continue;

    const existing = byVocabId.get(ans.vocabItemId) ?? {
      vocabItemId: meta.vocabItemId,
      term: meta.term,
      translation: meta.translation,
      exampleSentence: meta.exampleSentence,
      imageUrl: isSafeImageUrl(meta.imageUrl) ? meta.imageUrl : null,
      missCount: 0,
      attemptCount: 0,
    };

    existing.attemptCount += 1;
    if (!ans.isCorrect) {
      existing.missCount += 1;
    }
    byVocabId.set(ans.vocabItemId, existing);
  }

  return Array.from(byVocabId.values())
    .filter((w) => w.missCount > 0)
    .sort((a, b) => b.missCount - a.missCount || a.term.localeCompare(b.term));
}

export type LiveArenaErrorCode =
  | 'pin_invalid'
  | 'nickname_required'
  | 'session_not_found'
  | 'session_closed'
  | 'late_join_locked'
  | 'already_kicked'
  | 'duplicate_nickname'
  | 'unauthorized_host'
  | 'round_closed'
  | 'empty_set'
  | 'package_not_found'
  | 'create_failed'
  | 'unknown';

export type LiveArenaOperationContext = 'create' | 'join' | 'host' | 'answer';

export interface LiveArenaErrorMessages {
  pinInvalid: string;
  nicknameRequired: string;
  sessionNotFound: string;
  sessionClosed: string;
  lateJoinLocked: string;
  alreadyKicked: string;
  duplicateNickname: string;
  unauthorizedHost: string;
  roundClosed: string;
  createFailed: string;
  packageNotFound: string;
  joinFailed: string;
}

export function extractLiveArenaErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err && 'message' in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

export function isLiveArenaSchemaOrNetworkError(err: unknown): boolean {
  const msg = extractLiveArenaErrorMessage(err);
  const lower = msg.toLowerCase();
  const codeField =
    typeof err === 'object' && err && 'code' in err
      ? String((err as { code: unknown }).code).toLowerCase()
      : '';

  return (
    codeField === '42p01' ||
    codeField === 'pgrst205' ||
    codeField === 'pgrst202' ||
    codeField === '42883' ||
    lower.includes('could not find the table') ||
    lower.includes('could not find the function') ||
    lower.includes('schema cache') ||
    lower.includes('does not exist') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed')
  );
}

/**
 * Classifies RPC/service errors strictly within the operation context so room
 * creation failures never get mislabeled as PIN lookup failures ("session_not_found").
 */
export function classifyLiveArenaRpcError(
  err: unknown,
  context: LiveArenaOperationContext = 'join'
): { code: LiveArenaErrorCode; message: string } {
  const msg = extractLiveArenaErrorMessage(err);
  const lower = msg.toLowerCase();

  if (
    lower.includes('authentication required') ||
    lower.includes('not authenticated') ||
    lower.includes('forbidden') ||
    lower.includes('only teachers') ||
    lower.includes('only the room host')
  ) {
    return { code: 'unauthorized_host', message: msg };
  }

  if (lower.includes('empty vocabulary')) {
    return { code: 'empty_set', message: msg };
  }

  if (lower.includes('vocabulary package not found')) {
    return { code: 'package_not_found', message: msg };
  }

  if (context === 'create') {
    return { code: 'create_failed', message: msg };
  }

  if (lower.includes('valid 6-digit pin') || lower.includes('platný 6místný pin')) {
    return { code: 'pin_invalid', message: msg };
  }
  if (lower.includes('nickname') || lower.includes('přezdívk')) {
    if (lower.includes('already taken') || lower.includes('obsazen')) {
      return { code: 'duplicate_nickname', message: msg };
    }
    return { code: 'nickname_required', message: msg };
  }
  if (
    lower.includes('already closed') ||
    lower.includes('has closed') ||
    lower.includes('ukončena')
  ) {
    return { code: 'session_closed', message: msg };
  }
  if (lower.includes('already started') || lower.includes('late join')) {
    return { code: 'late_join_locked', message: msg };
  }
  if (lower.includes('removed') || lower.includes('kicked') || lower.includes('odebrán')) {
    return { code: 'already_kicked', message: msg };
  }
  if (lower.includes('round') || lower.includes('expired') || lower.includes('already submitted')) {
    return { code: 'round_closed', message: msg };
  }
  if (lower.includes('not found') || lower.includes('nebyla nalezena')) {
    return { code: 'session_not_found', message: msg };
  }
  return { code: 'unknown', message: msg };
}

export function resolveLiveArenaJoinErrorMessage(
  code: LiveArenaErrorCode,
  errors: LiveArenaErrorMessages,
  emptySetError: string
): string {
  switch (code) {
    case 'pin_invalid':
      return errors.pinInvalid;
    case 'nickname_required':
      return errors.nicknameRequired;
    case 'session_not_found':
      return errors.sessionNotFound;
    case 'session_closed':
      return errors.sessionClosed;
    case 'late_join_locked':
      return errors.lateJoinLocked;
    case 'already_kicked':
      return errors.alreadyKicked;
    case 'duplicate_nickname':
      return errors.duplicateNickname;
    case 'unauthorized_host':
      return errors.unauthorizedHost;
    case 'empty_set':
      return emptySetError;
    default:
      return errors.joinFailed;
  }
}

export function resolveLiveArenaCreateErrorMessage(
  code: LiveArenaErrorCode,
  errors: LiveArenaErrorMessages,
  emptySetError: string
): string {
  switch (code) {
    case 'unauthorized_host':
      return errors.unauthorizedHost;
    case 'empty_set':
      return emptySetError;
    case 'package_not_found':
      return errors.packageNotFound;
    case 'create_failed':
    default:
      return errors.createFailed;
  }
}

