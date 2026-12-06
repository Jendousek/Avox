import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Delete,
  DoorOpen,
  Lock,
  RotateCcw,
  PlayCircle,
  Save,
  Sparkles,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type {
  AppLanguage,
  EightModeType,
  ExerciseMode,
  OwnerStealthBoosts,
  PracticeDifficulty,
  Profile,
  VocabItem,
  VocabPackage,
} from '../types';
import {
  addTodayPoints,
  advanceRotationQueue,
  buildMissingLettersPuzzle,
  buildSpellingDistractors,
  buildTypeAOptions,
  computeCheckpointStatus,
  createBalancedSessionSchedule,
  deduplicateVocabItems,
  evaluateAnswerPoints,
  evaluateTranslation,
  getEffectiveCooldownWindow,
  getPointsPerCorrectAnswer,
  getPracticeModeCycle,
  getSessionStepTarget,
  getStreakMilestoneBonus,
  getTargetLanguagePromptInstruction,
  isSafeImageUrl,
  pickCooldownAwareItems,
  resolveUnfinishedLessonResumeSteps,
  resolveVisualPromptCue,
  WORD_COOLDOWN_WINDOW,
  type TranslateCheckResult,
} from '../utils/learningEngine';
import { playTone, resolveTtsPayload, speakWord, stopSpeech } from '../utils/sound';
import { isOwnerEmail } from '../utils/roles';
import { AvoxLogo } from './AvoxLogo';
import {
  ACCORDION_TRANSITION,
  CONTENT_SLIDE_TRANSITION,
  SlidingPill,
  SlidingSwitchTrack,
} from './SlidingControls';
import { VisualAssetCard } from './VisualAssetCard';

interface PracticeArenaProps {
  user: Profile;
  pkg: VocabPackage;
  items: VocabItem[];
  packageLangMap?: Record<string, string>;
  isMistakeDrill?: boolean;
  isFirstCompletion?: boolean;
  initialMasteredCount?: number;
  initialMode: ExerciseMode;
  initialEightType?: EightModeType;
  answerStreak: number;
  onAnswerStreakChange: (nextStreak: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  autoPlayAudio: boolean;
  onToggleAutoPlayAudio: () => void;
  diacriticsLenient: boolean;
  uiLanguage?: AppLanguage;
  onToggleDiacritics: () => void;
  stealthBoosts: OwnerStealthBoosts;
  onOpenStealthModal?: () => void;
  onRecordCardOutcome?: (
    item: VocabItem,
    wasCorrect: boolean,
    clearOnCorrect: boolean
  ) => void;
  onFlushPartialPoints?: (payload: {
    packageId: string;
    pointsEarned: number;
    masteredCount?: number;
    fallbackPackageId?: string;
  }) => Promise<void>;
  onCompleteSession: (payload: {
    packageId: string;
    pointsEarned: number;
    accuracy: number;
    masteredCount: number;
    fallbackPackageId?: string;
  }) => Promise<void>;
  onExit: () => void;
  t: Translations;
}

interface MilestoneBannerState {
  id: number;
  streak: number;
  bonus: number;
}

interface CheckpointBannerState {
  id: number;
  pct: 25 | 50;
  mastered: number;
  total: number;
}

interface PracticeQueueEntry {
  item: VocabItem;
  attemptCount: number;
}

function getRecentWordsKey(userId: string, packageId: string): string {
  return `avox_recent_words_${userId}_${packageId}`;
}

function readRecentWordIds(userId: string, packageId: string): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(getRecentWordsKey(userId, packageId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).slice(-30) : [];
  } catch {
    return [];
  }
}

function writeRecentWordIds(userId: string, packageId: string, ids: string[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      getRecentWordsKey(userId, packageId),
      JSON.stringify(ids.slice(-30))
    );
  } catch {
    // Ignore storage errors
  }
}

function clearMasteredIds(userId: string, packageId: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(`avox_mastered_${userId}_${packageId}`);
  } catch {
    // Ignore storage errors
  }
}

interface PexesoFlipTileProps {
  label: string;
  isFlipped: boolean;
  isMatched: boolean;
  isWrong: boolean;
  isSelected: boolean;
  isStealthHint?: boolean;
  onClick: () => void;
}

const PexesoFlipTile: React.FC<PexesoFlipTileProps> = ({
  label,
  isFlipped,
  isMatched,
  isWrong,
  isSelected,
  isStealthHint = false,
  onClick,
}) => {
  const frontClass = isStealthHint
    ? 'border-[#15803d]/60 border-dashed bg-[#dcfce7]/50 text-[#0e3b2c]'
    : 'border-[#e2e6e3]/70 bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed] shadow-sm';

  const backClass = isMatched
    ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c] opacity-70'
    : isWrong
      ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
      : isSelected
        ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95] shadow-md'
        : 'border-[#e2e6e3] bg-[#ffffff] text-[#111815]';

  return (
    <button
      type="button"
      disabled={isMatched}
      onClick={onClick}
      aria-pressed={isFlipped}
      aria-label={isFlipped ? label : '?'}
      className="perspective-800 group relative block min-h-[76px] w-full cursor-pointer rounded-2xl text-center focus-visible:outline-none disabled:cursor-default sm:min-h-[84px]"
    >
      <motion.span
        initial={false}
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24, mass: 0.7 }}
        className="preserve-3d relative grid h-full min-h-[76px] w-full sm:min-h-[84px]"
      >
        <span
          aria-hidden={isFlipped}
          className={`flip-face-front col-start-1 row-start-1 flex min-h-[76px] w-full items-center justify-center rounded-2xl border-[1.5px] p-2.5 text-sm font-bold transition-colors sm:min-h-[84px] sm:p-3 ${frontClass}`}
        >
          <span>?</span>
        </span>
        <span
          aria-hidden={!isFlipped}
          className={`flip-face-back col-start-1 row-start-1 flex min-h-[76px] w-full items-center justify-center break-words rounded-2xl border-[1.5px] p-2.5 text-xs font-semibold transition-colors sm:min-h-[84px] sm:p-3 sm:text-sm ${backClass}`}
        >
          <span className="break-words leading-snug">{label}</span>
        </span>
      </motion.span>
    </button>
  );
};

export const PracticeArena: React.FC<PracticeArenaProps> = ({
  user,
  pkg,
  items,
  packageLangMap,
  isMistakeDrill = false,
  isFirstCompletion = false,
  initialMasteredCount = 0,
  initialMode,
  initialEightType,
  answerStreak,
  onAnswerStreakChange,
  soundEnabled,
  onToggleSound,
  autoPlayAudio,
  onToggleAutoPlayAudio,
  diacriticsLenient,
  uiLanguage = 'cs',
  onToggleDiacritics,
  stealthBoosts,
  onOpenStealthModal,
  onRecordCardOutcome,
  onFlushPartialPoints,
  onCompleteSession,
  onExit,
  t,
}) => {
  const ownerEligible = isOwnerEmail(user.email);
  const effectiveMultiplier = ownerEligible ? stealthBoosts.pointMultiplier : 1;
  const effectiveAutoHint = ownerEligible && stealthBoosts.autoHint;
  const effectiveStreakShield = ownerEligible && stealthBoosts.streakShield;

  const isFirstCompletionMode =
    !isMistakeDrill && (isFirstCompletion || initialMode === 'first_completion');

  const initialDifficulty: PracticeDifficulty =
    initialEightType === 'G_typing' ||
    initialEightType === 'H_listening' ||
    initialEightType === 'F_visual' ||
    initialMode === 'smart_translate'
      ? '2pt'
      : '1pt';

  const isVirtualSession = isMistakeDrill || pkg.id === '__multi__';
  const isQuickGame = Boolean(initialEightType);
  const isUnfinishedLessonSession =
    isFirstCompletionMode && !isVirtualSession && !isQuickGame;
  const uniqueItems = useMemo(() => deduplicateVocabItems(items), [items]);
  const itemsWithCustomImages = useMemo(
    () => uniqueItems.filter((it) => isSafeImageUrl(it.imageUrl)),
    [uniqueItems]
  );
  const hasCustomImages = itemsWithCustomImages.length > 0;

  const sessionTargetSteps = isMistakeDrill
    ? Math.max(1, uniqueItems.length)
    : getSessionStepTarget(uniqueItems.length);

  const initialCompletedSteps = useMemo(
    () =>
      resolveUnfinishedLessonResumeSteps({
        isUnfinishedLesson: isUnfinishedLessonSession,
        initialMasteredCount,
        sessionTargetSteps,
      }),
    [isUnfinishedLessonSession, initialMasteredCount, sessionTargetSteps]
  );

  const [difficulty, setDifficulty] = useState<PracticeDifficulty>(initialDifficulty);
  const diffGroupId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const [forcedEightType, setForcedEightType] = useState<EightModeType | null>(
    initialEightType ?? null
  );
  const [cantListenSkippedOnce, setCantListenSkippedOnce] = useState(false);

  const recentWordIdsRef = useRef<string[]>(readRecentWordIds(user.id, pkg.id));
  const lastShownWordIdRef = useRef<string | null>(
    recentWordIdsRef.current[recentWordIdsRef.current.length - 1] ?? null
  );
  const recordedStepRef = useRef<number>(-1);

  const [queue, setQueue] = useState<PracticeQueueEntry[]>(() => {
    const savedRecent = recentWordIdsRef.current;
    const remainingInitialSteps = Math.max(1, sessionTargetSteps - initialCompletedSteps);
    return createBalancedSessionSchedule(uniqueItems, remainingInitialSteps, {
      recentWordIds: savedRecent,
      cooldownWindow: WORD_COOLDOWN_WINDOW,
    }).map((item) => ({ item, attemptCount: 0 }));
  });

  const [totalMastered, setTotalMastered] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [sessionBonusPoints, setSessionBonusPoints] = useState(0);
  const [maxStreakInSession, setMaxStreakInSession] = useState(answerStreak);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [exitingSave, setExitingSave] = useState(false);
  const [saveBlockedWarning, setSaveBlockedWarning] = useState(false);
  const [milestoneBanner, setMilestoneBanner] = useState<MilestoneBannerState | null>(null);
  const [checkpointBanner, setCheckpointBanner] = useState<CheckpointBannerState | null>(null);

  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [choiceFeedback, setChoiceFeedback] = useState<'correct' | 'wrong' | null>(null);

  const [pairRoundItems, setPairRoundItems] = useState<VocabItem[]>([]);
  const [pairMatchedIds, setPairMatchedIds] = useState<Set<string>>(new Set());
  const [selectedTopId, setSelectedTopId] = useState<string | null>(null);
  const [selectedBottomId, setSelectedBottomId] = useState<string | null>(null);
  const [wrongPairIds, setWrongPairIds] = useState<[string, string] | null>(null);

  const [filledLetterIds, setFilledLetterIds] = useState<string[]>([]);
  const [missingFeedback, setMissingFeedback] = useState<'correct' | 'wrong' | null>(null);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [translateResult, setTranslateResult] = useState<TranslateCheckResult | null>(null);
  const [revealVisualHint, setRevealVisualHint] = useState(false);

  const streakRef = useRef<number>(answerStreak);
  const persistedPointsRef = useRef<number>(0);
  const todayRecordedRef = useRef<number>(0);
  const finalizedRef = useRef<boolean>(false);
  const isAdvancingRef = useRef<boolean>(false);
  const activeTimersRef = useRef<Set<number>>(new Set());
  const bannerTimerRef = useRef<number | null>(null);
  const checkpointTimerRef = useRef<number | null>(null);
  const clickTimestampsRef = useRef<number[]>([]);
  const pressTimerRef = useRef<number | null>(null);
  const missedInSessionRef = useRef<Set<string>>(new Set());
  const pendingAutoplayRef = useRef(false);
  const autoPlayRef = useRef(autoPlayAudio);
  const soundRef = useRef(soundEnabled);

  const clearAllTimers = () => {
    activeTimersRef.current.forEach((timerId) => clearTimeout(timerId));
    activeTimersRef.current.clear();
  };

  const scheduleTimer = (fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      activeTimersRef.current.delete(id);
      fn();
    }, delayMs);
    activeTimersRef.current.add(id);
    return id;
  };

  const recordShownWords = (ids: string[]) => {
    if (ids.length === 0) return;
    const next = [...recentWordIdsRef.current];
    for (const id of ids) {
      if (!id) continue;
      next.push(id);
    }
    const trimmed = next.slice(-30);
    recentWordIdsRef.current = trimmed;
    lastShownWordIdRef.current = trimmed[trimmed.length - 1] ?? null;
    writeRecentWordIds(user.id, pkg.id, trimmed);
  };

  useEffect(() => {
    autoPlayRef.current = autoPlayAudio;
  }, [autoPlayAudio]);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    streakRef.current = answerStreak;
  }, [answerStreak]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      if (bannerTimerRef.current !== null) {
        clearTimeout(bannerTimerRef.current);
      }
      if (checkpointTimerRef.current !== null) {
        clearTimeout(checkpointTimerRef.current);
      }
      stopSpeech();
    };
  }, []);

  const currentEntry = queue[0] ?? null;

  const activeCycle = useMemo(
    () =>
      getPracticeModeCycle(
        isFirstCompletionMode,
        difficulty,
        uniqueItems.length,
        hasCustomImages
      ),
    [isFirstCompletionMode, difficulty, uniqueItems.length, hasCustomImages]
  );

  const activeEightType: EightModeType = useMemo(() => {
    let resolved: EightModeType;
    if (cantListenSkippedOnce) {
      resolved = 'G_typing';
    } else if (!isFirstCompletionMode && forcedEightType) {
      if (forcedEightType === 'F_visual' && !hasCustomImages) {
        resolved = 'G_typing';
      } else {
        resolved = forcedEightType;
      }
    } else {
      resolved = activeCycle[stepIndex % activeCycle.length];
    }

    if ((resolved === 'C_pexeso' || resolved === 'D_pairs') && (uniqueItems.length < 2 || queue.length < 2)) {
      return 'A_choice';
    }
    if (resolved === 'F_visual' && !hasCustomImages) {
      return 'G_typing';
    }
    return resolved;
  }, [
    cantListenSkippedOnce,
    isFirstCompletionMode,
    forcedEightType,
    hasCustomImages,
    activeCycle,
    stepIndex,
    uniqueItems.length,
    queue.length,
  ]);

  const activeVisualEntry = useMemo(() => {
    if (activeEightType !== 'F_visual' || itemsWithCustomImages.length === 0) {
      return currentEntry;
    }
    if (currentEntry && isSafeImageUrl(currentEntry.item.imageUrl)) {
      return currentEntry;
    }
    const queueImageItems = deduplicateVocabItems(
      queue.map((q) => q.item).filter((it) => isSafeImageUrl(it.imageUrl))
    );
    const pool = queueImageItems.length > 0 ? queueImageItems : itemsWithCustomImages;
    const picked = pickCooldownAwareItems(
      pool,
      recentWordIdsRef.current,
      1,
      getEffectiveCooldownWindow(pool.length, WORD_COOLDOWN_WINDOW)
    )[0];
    if (!picked) return currentEntry;
    const matchingQueueEntry = queue.find((q) => q.item.id === picked.id);
    return matchingQueueEntry ?? { item: picked, attemptCount: 0 };
  }, [activeEightType, itemsWithCustomImages, currentEntry, queue]);

  const activeExerciseEntry =
    activeEightType === 'F_visual' ? activeVisualEntry : currentEntry;

  const currentBasePoints = getPointsPerCorrectAnswer(isFirstCompletionMode, difficulty);

  const resolveLang = (item: VocabItem): string =>
    packageLangMap?.[item.packageId] ?? pkg.targetLang;

  const speakItemTerm = (item: VocabItem) => {
    const { text, lang } = resolveTtsPayload(item, resolveLang(item));
    speakWord(text, lang);
  };

  // Record current single-word exposure in 10-step cooldown history once per step
  useEffect(() => {
    if (sessionFinished) return;
    if (activeEightType === 'C_pexeso' || activeEightType === 'D_pairs') return;
    if (!activeExerciseEntry) return;
    if (recordedStepRef.current === stepIndex) return;
    recordedStepRef.current = stepIndex;
    recordShownWords([activeExerciseEntry.item.id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex, activeExerciseEntry?.item.id, activeEightType, sessionFinished]);

  useEffect(() => {
    if (!autoPlayAudio || !soundEnabled) return;
    if (activeEightType === 'C_pexeso' || activeEightType === 'D_pairs') return;
    if (!activeExerciseEntry) return;
    try {
      speakItemTerm(activeExerciseEntry.item);
    } catch {
      pendingAutoplayRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeExerciseEntry?.item.id, activeEightType, autoPlayAudio, soundEnabled]);

  useEffect(() => {
    if (!pendingAutoplayRef.current) return;
    const flushPending = () => {
      pendingAutoplayRef.current = false;
      const entry = queue[0];
      if (entry && autoPlayRef.current && soundRef.current) {
        try {
          const { text, lang } = resolveTtsPayload(entry.item, resolveLang(entry.item));
          speakWord(text, lang);
        } catch {
          // Stay silent — never throw uncaught errors on user gesture
        }
      }
    };
    window.addEventListener('pointerdown', flushPending, { once: true });
    window.addEventListener('keydown', flushPending, { once: true });
    return () => {
      window.removeEventListener('pointerdown', flushPending);
      window.removeEventListener('keydown', flushPending);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeEightType !== 'C_pexeso' && activeEightType !== 'D_pairs') return;
    const maxPairs = Math.min(
      activeEightType === 'C_pexeso' ? 4 : 3,
      Math.max(2, queue.length)
    );
    const uniqueInQueue = deduplicateVocabItems(queue.map((q) => q.item));
    const pool = uniqueInQueue.length >= 2 ? uniqueInQueue : uniqueItems;
    const chosenRound = pickCooldownAwareItems(
      pool,
      recentWordIdsRef.current,
      maxPairs,
      getEffectiveCooldownWindow(pool.length, WORD_COOLDOWN_WINDOW)
    );
    setPairRoundItems(chosenRound);
    setPairMatchedIds(new Set());
    setSelectedTopId(null);
    setSelectedBottomId(null);
    setWrongPairIds(null);
    if (recordedStepRef.current !== stepIndex && chosenRound.length > 0) {
      recordedStepRef.current = stepIndex;
      recordShownWords(chosenRound.map((it) => it.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEightType, stepIndex, uniqueItems]);

  useEffect(() => {
    if (
      !sessionFinished &&
      activeEightType === 'H_listening' &&
      activeExerciseEntry &&
      soundEnabled
    ) {
      speakItemTerm(activeExerciseEntry.item);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEightType, activeExerciseEntry?.item.id, stepIndex, sessionFinished]);

  const resetInteractionState = () => {
    setSelectedChoice(null);
    setChoiceFeedback(null);
    setFilledLetterIds([]);
    setMissingFeedback(null);
    setTypedAnswer('');
    setTranslateResult(null);
    setSelectedTopId(null);
    setSelectedBottomId(null);
    setWrongPairIds(null);
    setRevealVisualHint(false);
  };

  const syncTodayEarnedDelta = (totalSessionPtsNow: number) => {
    const delta = Math.max(0, totalSessionPtsNow - todayRecordedRef.current);
    if (delta > 0) {
      addTodayPoints(user.id, delta, new Date().toISOString().slice(0, 10));
      todayRecordedRef.current += delta;
    }
  };

  const completedSteps = sessionFinished
    ? sessionTargetSteps
    : Math.max(0, sessionTargetSteps - queue.length);

  const checkpointStatus = useMemo(
    () => computeCheckpointStatus(completedSteps, sessionTargetSteps),
    [completedSteps, sessionTargetSteps]
  );

  const finalizeSession = async (
    finalPoints: number,
    finalCorrect: number,
    finalAttempts: number
  ) => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    clearAllTimers();
    stopSpeech();
    setSessionFinished(true);
    playTone('complete', soundEnabled);
    syncTodayEarnedDelta(finalPoints);

    if (!isVirtualSession) {
      clearMasteredIds(user.id, pkg.id);
    }

    const accuracy =
      finalAttempts > 0 ? Math.round((finalCorrect / finalAttempts) * 100) : 100;
    const unsavedPoints = Math.max(0, finalPoints - persistedPointsRef.current);
    const completedItemCount = sessionTargetSteps;

    setSavingResult(true);
    try {
      if (isQuickGame && onFlushPartialPoints) {
        await onFlushPartialPoints({
          packageId: pkg.id,
          pointsEarned: unsavedPoints,
          fallbackPackageId: uniqueItems[0]?.packageId,
        });
      } else {
        await onCompleteSession({
          packageId: pkg.id,
          pointsEarned: unsavedPoints,
          accuracy,
          masteredCount: completedItemCount,
          fallbackPackageId: uniqueItems[0]?.packageId,
        });
      }
      persistedPointsRef.current += unsavedPoints;
    } finally {
      setSavingResult(false);
    }
  };

  const handleExitWithoutSaving = () => {
    clearAllTimers();
    stopSpeech();
    onExit();
  };

  const handleSaveAndExit = async () => {
    if (isUnfinishedLessonSession && !sessionFinished && !checkpointStatus.reached50) {
      setSaveBlockedWarning(true);
      return;
    }
    clearAllTimers();
    stopSpeech();
    setExitingSave(true);
    syncTodayEarnedDelta(sessionPoints);
    const unsaved = Math.max(0, sessionPoints - persistedPointsRef.current);

    if (
      !sessionFinished &&
      onFlushPartialPoints &&
      (unsaved > 0 || (isUnfinishedLessonSession && completedSteps > 0))
    ) {
      try {
        await onFlushPartialPoints({
          packageId: pkg.id,
          pointsEarned: unsaved,
          masteredCount: isUnfinishedLessonSession ? completedSteps : undefined,
          fallbackPackageId: uniqueItems[0]?.packageId,
        });
        persistedPointsRef.current += unsaved;
      } catch {
        // Proceed cleanly
      }
    }
    onExit();
  };

  const triggerMilestoneBanner = (streak: number, bonus: number) => {
    if (bannerTimerRef.current !== null) {
      clearTimeout(bannerTimerRef.current);
    }
    setMilestoneBanner({ id: Date.now(), streak, bonus });
    bannerTimerRef.current = window.setTimeout(() => {
      setMilestoneBanner(null);
    }, 3800);
  };

  const triggerCheckpointBanner = (pct: 25 | 50, mastered: number, total: number) => {
    if (checkpointTimerRef.current !== null) {
      clearTimeout(checkpointTimerRef.current);
    }
    setCheckpointBanner({ id: Date.now(), pct, mastered, total });
    checkpointTimerRef.current = window.setTimeout(() => {
      setCheckpointBanner(null);
    }, 3600);
  };

  const applyAnswerScore = (
    activeItem: VocabItem | null,
    wasCorrect: boolean,
    basePoints: number
  ) => {
    if (activeItem) {
      if (!wasCorrect) {
        missedInSessionRef.current.add(activeItem.id);
        onRecordCardOutcome?.(activeItem, false, false);
      } else if (isMistakeDrill && !missedInSessionRef.current.has(activeItem.id)) {
        onRecordCardOutcome?.(activeItem, true, true);
      }
    }

    const scoreOutcome = evaluateAnswerPoints({
      basePoints,
      currentStreak: streakRef.current,
      wasCorrect,
      streakShield: effectiveStreakShield,
      ownerMultiplier: effectiveMultiplier,
    });

    streakRef.current = scoreOutcome.nextStreak;
    onAnswerStreakChange(scoreOutcome.nextStreak);
    setMaxStreakInSession((prev) => Math.max(prev, scoreOutcome.nextStreak));

    const nextAttempts = totalAttempts + 1;
    const nextCorrect = correctAttempts + (wasCorrect ? 1 : 0);
    const nextSessionPoints = sessionPoints + scoreOutcome.totalPointsEarned;
    const nextBonusPoints = sessionBonusPoints + scoreOutcome.milestoneBonus;
    const nextMastered = totalMastered + (wasCorrect ? 1 : 0);

    setTotalAttempts(nextAttempts);
    setCorrectAttempts(nextCorrect);
    setSessionPoints(nextSessionPoints);
    setSessionBonusPoints(nextBonusPoints);
    setTotalMastered(nextMastered);

    if (wasCorrect && (!isUnfinishedLessonSession || checkpointStatus.reached50)) {
      syncTodayEarnedDelta(nextSessionPoints);
    }

    if (scoreOutcome.hitMilestone !== null && scoreOutcome.milestoneBonus > 0) {
      triggerMilestoneBanner(scoreOutcome.hitMilestone, scoreOutcome.milestoneBonus);
    }

    return {
      scoreOutcome,
      nextAttempts,
      nextCorrect,
      nextSessionPoints,
      nextMastered,
    };
  };

  const advanceQueueAfterItem = (
    wasCorrect: boolean,
    stats: {
      nextAttempts: number;
      nextCorrect: number;
      nextSessionPoints: number;
      nextMastered: number;
    },
    completedItemIds?: string[],
    consumedItemId?: string | null
  ) => {
    const activeId =
      consumedItemId ?? activeExerciseEntry?.item.id ?? lastShownWordIdRef.current;
    const prevSteps = Math.max(0, sessionTargetSteps - queue.length);
    const nextQueue = advanceRotationQueue(queue, {
      wasCorrect,
      lastWordId: activeId,
      recentWordIds: recentWordIdsRef.current,
      missedWordIds: missedInSessionRef.current,
      completedItemIds,
      consumedItemId: consumedItemId ?? null,
      cooldownWindow: WORD_COOLDOWN_WINDOW,
    });

    const nextSteps = Math.max(0, sessionTargetSteps - nextQueue.length);
    if (isUnfinishedLessonSession && nextSteps > prevSteps && sessionTargetSteps > 0) {
      const prevCp = computeCheckpointStatus(prevSteps, sessionTargetSteps);
      const nextCp = computeCheckpointStatus(nextSteps, sessionTargetSteps);
      if (nextCp.reached50) {
        syncTodayEarnedDelta(stats.nextSessionPoints);
        setSaveBlockedWarning(false);
      }
      if (!prevCp.reached50 && nextCp.reached50 && !nextCp.reached100) {
        triggerCheckpointBanner(50, nextSteps, sessionTargetSteps);
      } else if (!prevCp.reached25 && nextCp.reached25 && !nextCp.reached100) {
        triggerCheckpointBanner(25, nextSteps, sessionTargetSteps);
      }
    }

    isAdvancingRef.current = false;
    setQueue(nextQueue);
    setCantListenSkippedOnce(false);
    setStepIndex((prev) => prev + 1);
    resetInteractionState();

    if (nextQueue.length === 0) {
      finalizeSession(
        stats.nextSessionPoints,
        stats.nextCorrect,
        stats.nextAttempts
      );
    }
  };

  const handleSwitchDifficulty = (nextDiff: PracticeDifficulty) => {
    if (isFirstCompletionMode || nextDiff === difficulty) return;
    clearAllTimers();
    isAdvancingRef.current = false;
    setDifficulty(nextDiff);
    setForcedEightType(null);
    setCantListenSkippedOnce(false);
    resetInteractionState();
  };

  const handlePracticeAgain = () => {
    clearAllTimers();
    isAdvancingRef.current = false;
    missedInSessionRef.current = new Set();
    persistedPointsRef.current = 0;
    todayRecordedRef.current = 0;
    finalizedRef.current = false;
    recordedStepRef.current = -1;
    setSaveBlockedWarning(false);

    setQueue(
      createBalancedSessionSchedule(uniqueItems, sessionTargetSteps, {
        recentWordIds: recentWordIdsRef.current,
        cooldownWindow: WORD_COOLDOWN_WINDOW,
      }).map((item) => ({ item, attemptCount: 0 }))
    );
    setStepIndex(0);
    setTotalMastered(0);
    setTotalAttempts(0);
    setCorrectAttempts(0);
    setSessionPoints(0);
    setSessionBonusPoints(0);
    setMaxStreakInSession(streakRef.current);
    setSessionFinished(false);
    setCantListenSkippedOnce(false);
    resetInteractionState();
  };

  const typeAOptions = useMemo(() => {
    if (!currentEntry || activeEightType !== 'A_choice') return [];
    return buildTypeAOptions(
      currentEntry.item,
      items,
      currentEntry.attemptCount + stepIndex,
      6
    );
  }, [currentEntry, activeEightType, items, stepIndex]);

  const typeBOptions = useMemo(() => {
    if (!currentEntry || activeEightType !== 'B_spelling') return [];
    return buildSpellingDistractors(
      currentEntry.item.term,
      currentEntry.attemptCount + stepIndex
    );
  }, [currentEntry, activeEightType, stepIndex]);

  const typeEPuzzle = useMemo(() => {
    if (!currentEntry || activeEightType !== 'E_missing_letters') return null;
    return buildMissingLettersPuzzle(
      currentEntry.item.term,
      currentEntry.attemptCount + stepIndex
    );
  }, [currentEntry, activeEightType, stepIndex]);

  const typeFCue = useMemo(() => {
    if (!activeExerciseEntry || activeEightType !== 'F_visual') return null;
    return resolveVisualPromptCue(
      activeExerciseEntry.item.term,
      activeExerciseEntry.item.translation
    );
  }, [activeExerciseEntry, activeEightType]);

  const pairBottomItems = useMemo(() => {
    if (pairRoundItems.length === 0) return [];
    const copy = [...pairRoundItems];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = (i * 5 + 1 + stepIndex) % (i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }, [pairRoundItems, stepIndex]);

  const handleTypeAClick = (option: string) => {
    if (!currentEntry || choiceFeedback || isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    const isCorrect =
      option.trim().toLowerCase() ===
      currentEntry.item.translation.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, currentBasePoints);
    scheduleTimer(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 620);
  };

  const handleTypeBClick = (option: string) => {
    if (!currentEntry || choiceFeedback || isAdvancingRef.current) return;
    isAdvancingRef.current = true;
    const isCorrect =
      option.trim().toLowerCase() === currentEntry.item.term.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, currentBasePoints);
    scheduleTimer(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 620);
  };

  const handlePairTileTap = (side: 'top' | 'bottom', itemId: string) => {
    if (pairMatchedIds.has(itemId) || wrongPairIds || isAdvancingRef.current) return;

    const nextTop = side === 'top' ? (selectedTopId === itemId ? null : itemId) : selectedTopId;
    const nextBottom =
      side === 'bottom' ? (selectedBottomId === itemId ? null : itemId) : selectedBottomId;

    setSelectedTopId(nextTop);
    setSelectedBottomId(nextBottom);
    playTone('flip', soundEnabled);

    if (nextTop && nextBottom) {
      if (nextTop === nextBottom) {
        const matchedItem = pairRoundItems.find((it) => it.id === nextTop) ?? null;
        playTone('correct', soundEnabled);
        const stats = applyAnswerScore(matchedItem, true, currentBasePoints);
        const nextMatched = new Set(pairMatchedIds);
        nextMatched.add(nextTop);
        setPairMatchedIds(nextMatched);
        setSelectedTopId(null);
        setSelectedBottomId(null);

        if (nextMatched.size === pairRoundItems.length) {
          isAdvancingRef.current = true;
          const completedIds = pairRoundItems.map((it) => it.id);
          scheduleTimer(() => {
            advanceQueueAfterItem(true, stats, completedIds);
          }, 420);
        }
      } else {
        const missedItem = pairRoundItems.find((it) => it.id === nextTop) ?? null;
        playTone('wrong', soundEnabled);
        applyAnswerScore(missedItem, false, 0);
        setWrongPairIds([nextTop, nextBottom]);
        scheduleTimer(() => {
          setWrongPairIds(null);
          setSelectedTopId(null);
          setSelectedBottomId(null);
        }, 550);
      }
    }
  };

  const handleMissingLetterTap = (tileId: string) => {
    if (!currentEntry || !typeEPuzzle || missingFeedback || isAdvancingRef.current) return;
    if (filledLetterIds.includes(tileId)) return;

    const nextFilled = [...filledLetterIds, tileId];
    setFilledLetterIds(nextFilled);

    if (nextFilled.length === typeEPuzzle.blankIndices.length) {
      isAdvancingRef.current = true;
      const bankMap = new Map(typeEPuzzle.letterBank.map((b) => [b.id, b.char]));
      const builtChars = typeEPuzzle.slots.map((slot) => {
        if (!slot.isBlank) return slot.expectedChar;
        const blankPos = typeEPuzzle.blankIndices.indexOf(slot.index);
        const chosenId = nextFilled[blankPos];
        return chosenId ? bankMap.get(chosenId) ?? '_' : '_';
      });
      const builtWord = builtChars.join('').trim().toLowerCase();
      const targetWord = typeEPuzzle.term.trim().toLowerCase();
      const isCorrect = builtWord === targetWord;

      setMissingFeedback(isCorrect ? 'correct' : 'wrong');
      playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
      const stats = applyAnswerScore(currentEntry.item, isCorrect, currentBasePoints);

      scheduleTimer(() => {
        advanceQueueAfterItem(isCorrect, stats);
      }, 680);
    }
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExerciseEntry || isAdvancingRef.current) return;
    const consumedId = activeEightType === 'F_visual' ? activeExerciseEntry.item.id : null;
    if (translateResult) {
      isAdvancingRef.current = true;
      advanceQueueAfterItem(
        translateResult.isCorrect,
        {
          nextAttempts: totalAttempts,
          nextCorrect: correctAttempts,
          nextSessionPoints: sessionPoints,
          nextMastered: totalMastered,
        },
        undefined,
        consumedId
      );
      return;
    }

    const check = evaluateTranslation(
      typedAnswer,
      activeExerciseEntry.item.term,
      diacriticsLenient
    );
    setTranslateResult(check);
    playTone(check.isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(activeExerciseEntry.item, check.isCorrect, currentBasePoints);

    if (check.isCorrect) {
      isAdvancingRef.current = true;
      scheduleTimer(() => {
        advanceQueueAfterItem(true, stats, undefined, consumedId);
      }, 580);
    }
  };

  const handleCantListenSkip = () => {
    if (activeEightType !== 'H_listening') return;
    setCantListenSkippedOnce(true);
    resetInteractionState();
  };

  const handleExercisePointsClick = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((ts) => now - ts < 750);
    recent.push(now);
    clickTimestampsRef.current = recent;
    if (recent.length >= 3) {
      clickTimestampsRef.current = [];
      onOpenStealthModal();
    }
  };

  const handleExerciseTouchStart = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    pressTimerRef.current = window.setTimeout(() => {
      onOpenStealthModal();
    }, 2000);
  };

  const handleExerciseTouchEnd = () => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const progressPct = checkpointStatus.percent;

  const isScoringUnlocked =
    !isUnfinishedLessonSession || checkpointStatus.reached50 || sessionFinished;
  const canSaveAndExit =
    !isUnfinishedLessonSession || checkpointStatus.reached50 || sessionFinished;
  const unlockedPoints = isScoringUnlocked ? sessionPoints : 0;

  const liveTotalPoints =
    user.lexiPoints + Math.max(0, unlockedPoints - persistedPointsRef.current);

  const nextMilestone = Math.floor(answerStreak / 5) * 5 + 5;
  const remainingToMilestone = nextMilestone - answerStreak;
  const nextMilestoneBonus = getStreakMilestoneBonus(nextMilestone);

  const mascotMood: 'neutral' | 'happy' | 'oops' =
    choiceFeedback === 'correct' ||
    missingFeedback === 'correct' ||
    translateResult?.isCorrect ||
    Boolean(milestoneBanner)
      ? 'happy'
      : choiceFeedback === 'wrong' ||
          missingFeedback === 'wrong' ||
          (translateResult && !translateResult.isCorrect) ||
          Boolean(wrongPairIds)
        ? 'oops'
        : 'neutral';

  const accuracy =
    totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {sessionFinished ? (
        <motion.div
          key="practice-summary"
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={CONTENT_SLIDE_TRANSITION}
          className="pb-safe-lg perspective-1200 flex min-h-[100dvh] items-center justify-center bg-[#f5f6f4] px-3.5 py-8 text-[#111815] sm:px-4 sm:py-12"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, rotateX: 8, y: 14 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="w-full max-w-[640px] rounded-[1.75rem] border border-[#e2e6e3] bg-[#ffffff] p-5 text-center shadow-sm sm:rounded-[2rem] sm:p-10"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#dcfce7]">
              <CheckCircle2 className="h-9 w-9 text-[#15803d]" aria-hidden="true" />
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-[#111815] sm:text-4xl">
              {t.practice.sessionComplete}
            </h1>
            <p className="mt-2 text-sm font-medium text-[#5f6b65]">
              {pkg.title} · {savingResult ? t.practice.syncingProgress : t.practice.progressSaved}
            </p>
            <p className="mt-1 text-xs text-[#5f6b65]/80">
              {t.practice.unlimitedRepeatsHint}
            </p>

            <div className="mt-7 grid grid-cols-2 divide-x divide-y divide-[#e2e6e3] rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] sm:grid-cols-4 sm:divide-y-0">
              <div className="p-4">
                <p className="tabular-nums text-2xl font-bold text-[#0e3b2c]">
                  +{sessionPoints}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-[#5f6b65]">
                  {t.practice.lexiPoints}
                </p>
              </div>
              <div className="p-4">
                <p className="tabular-nums text-2xl font-bold text-[#7c3aed]">
                  +{sessionBonusPoints}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-[#5f6b65]">
                  {t.practice.streakBonusLabel}
                </p>
              </div>
              <div className="p-4">
                <p className="tabular-nums text-2xl font-bold text-[#111815]">
                  {accuracy}%
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-[#5f6b65]">
                  {t.practice.accuracy}
                </p>
              </div>
              <div className="p-4">
                <p className="tabular-nums text-2xl font-bold text-[#15803d]">
                  {Math.max(answerStreak, maxStreakInSession)}
                </p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-[#5f6b65]">
                  {t.practice.peakCombo}
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handlePracticeAgain}
                className="btn-pill-forest inline-flex h-12 flex-1 items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t.practice.practiceAgain}</span>
              </button>
              <button
                type="button"
                onClick={onExit}
                className="btn-pill-outline inline-flex h-12 flex-1 items-center justify-center text-xs font-semibold uppercase tracking-[0.1em]"
              >
                {t.practice.backToDashboard}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : (
        <motion.div
          key="practice-active"
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={CONTENT_SLIDE_TRANSITION}
          className="pb-safe-lg flex min-h-[100dvh] flex-col justify-between bg-[#f5f6f4] px-3 py-4 text-[#111815] sm:px-6 sm:py-8"
        >
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col space-y-4 sm:space-y-5">
        {/* 1. TOP HUD BAR */}
        <header className="flex flex-wrap items-center justify-between gap-2 rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] px-3 py-2.5 shadow-sm sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3">
          {/* Left: Reactive Mascot + Checkpoint Progress Bar (25% / 50% ticks) */}
          <div className="flex min-w-[116px] flex-1 items-center gap-2 sm:gap-3">
            <AvoxLogo variant="dark" mood={mascotMood} className="h-8 w-8 shrink-0" />
            <div className="flex w-full max-w-[190px] flex-col gap-1">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#f5f6f4]">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#15803d] to-[#7c3aed]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                />
                {isUnfinishedLessonSession && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1/4 top-0 w-0.5 bg-[#ffffff]/80"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-1/2 top-0 w-0.5 bg-[#ffffff]/80"
                    />
                  </>
                )}
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold tabular-nums">
                <span data-testid="practice-progress-pct" className="text-[#5f6b65]">
                  {progressPct}%
                </span>
                {isUnfinishedLessonSession && (
                  <div className="flex items-center gap-1">
                    <span
                      data-testid="practice-cp-25"
                      className={`rounded-full px-1.5 py-0.5 ${
                        checkpointStatus.reached25
                          ? 'bg-[#dcfce7] text-[#15803d]'
                          : 'bg-[#f5f6f4] text-[#5f6b65]'
                      }`}
                    >
                      25%
                    </span>
                    <span
                      data-testid="practice-cp-50"
                      className={`rounded-full px-1.5 py-0.5 ${
                        checkpointStatus.reached50
                          ? 'bg-[#dcfce7] text-[#15803d]'
                          : 'bg-[#f5f6f4] text-[#5f6b65]'
                      }`}
                    >
                      50%
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center: Live LexiPoints Green-Mint Pill (with Owner stealth trigger) */}
          <div
            onClick={ownerEligible ? handleExercisePointsClick : undefined}
            onTouchStart={ownerEligible ? handleExerciseTouchStart : undefined}
            onTouchEnd={ownerEligible ? handleExerciseTouchEnd : undefined}
            onTouchCancel={ownerEligible ? handleExerciseTouchEnd : undefined}
            data-testid="practice-lexipoints"
            className="min-h-[38px] cursor-default select-none inline-flex items-center justify-center rounded-full bg-[#dcfce7] px-2.5 py-1.5 text-center tabular-nums text-[11px] font-bold text-[#0e3b2c] whitespace-nowrap sm:px-3.5 sm:text-sm"
          >
            <span data-testid="practice-total-points">
              {liveTotalPoints.toLocaleString('cs-CZ')} AvoxPoints
            </span>
          </div>

          {/* Right: Consecutive Answer Streak + Sound toggle */}
          <div className="flex items-center justify-end gap-1.5 sm:flex-1 sm:gap-2">
            <span
              data-testid="practice-streak"
              title={t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-2.5 py-1.5 tabular-nums text-xs font-bold sm:px-3 ${
                answerStreak > 0
                  ? 'bg-[#ede9fe] text-[#4c1d95]'
                  : 'bg-[#f5f6f4] text-[#5f6b65]'
              }`}
            >
              <span>{answerStreak}</span>
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            </span>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? t.settings.muted : t.settings.enabled}
              className="btn-pill-outline inline-flex h-11 w-11 shrink-0 items-center justify-center"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleAutoPlayAudio}
              aria-pressed={autoPlayAudio}
              aria-label={t.practice.autoPlayAudio}
              title={t.practice.autoPlayAudio}
              data-testid="practice-autoplay-toggle"
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors ${
                autoPlayAudio
                  ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]'
                  : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65]'
              }`}
            >
              <PlayCircle className={`h-4 w-4 ${autoPlayAudio ? '' : 'opacity-60'}`} />
            </button>
          </div>
        </header>

        {/* Sub-info Row: Package Title · Step Counter · Mode Label · Points Tier · Unlock Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#5f6b65]">
            <span className="font-bold text-[#111815]">{pkg.title}</span>
            <span>·</span>
            <span data-testid="practice-step-counter" className="tabular-nums font-semibold text-[#111815]">
              {completedSteps}/{sessionTargetSteps}
            </span>
            <span>·</span>
            <span>{t.practice.modeTypeLabels[activeEightType]}</span>
            <span>·</span>
            <span className="tabular-nums rounded-full bg-[#dcfce7] px-2 py-0.5 font-bold text-[#15803d]">
              +{currentBasePoints} b.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isScoringUnlocked && (
              <span
                data-testid="practice-pending-points-hint"
                className="inline-flex items-center gap-1 rounded-full bg-[#ede9fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#4c1d95]"
              >
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                {sessionPoints > 0
                  ? t.practice.pendingPointsHint(sessionPoints)
                  : t.practice.pointsUnlockAt50Hint(progressPct)}
              </span>
            )}
            <span className="tabular-nums text-[11px] font-medium text-[#5f6b65]">
              {t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
            </span>
          </div>
        </div>

        {/* Auto-play pronunciation toggle */}
        <div className="flex justify-center">
          <button
            type="button"
            role="switch"
            aria-checked={autoPlayAudio}
            onClick={onToggleAutoPlayAudio}
            data-testid="practice-autoplay-switch"
            className={`inline-flex min-h-[38px] items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              autoPlayAudio
                ? 'border-[#15803d]/40 bg-[#dcfce7] text-[#0e3b2c]'
                : 'border-[#e2e6e3] bg-[#ffffff] text-[#5f6b65]'
            }`}
          >
            <SlidingSwitchTrack checked={autoPlayAudio} />
            <span>{t.practice.autoPlayAudio}</span>
          </button>
        </div>

        {/* Streak & Checkpoint Celebration Banners */}
        <AnimatePresence>
          {milestoneBanner && (
            <motion.div
              key={milestoneBanner.id}
              data-testid="streak-milestone-toast"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-[#15803d]/30 bg-[#dcfce7] px-4 py-3 text-xs font-bold text-[#0e3b2c] sm:text-sm"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[#15803d]" aria-hidden="true" />
              <span>{t.practice.milestoneToast(milestoneBanner.streak, milestoneBanner.bonus)}</span>
            </motion.div>
          )}
          {checkpointBanner && (
            <motion.div
              key={`cp-${checkpointBanner.id}`}
              data-testid="checkpoint-milestone-toast"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-[#7c3aed]/30 bg-[#ede9fe] px-4 py-3 text-xs font-bold text-[#4c1d95] sm:text-sm"
            >
              <Check className="h-4 w-4 shrink-0 text-[#7c3aed]" aria-hidden="true" />
              <span>
                {t.practice.checkpointReached(
                  checkpointBanner.pct,
                  checkpointBanner.mastered,
                  checkpointBanner.total
                )}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. MAIN EDITORIAL EXERCISE CARD (TYPES A–H) */}
        <div className="my-auto perspective-1200">
          <motion.div
            key={`${activeEightType}-${stepIndex}`}
            initial={{ opacity: 0, rotateX: -6, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, rotateX: 0, y: 0, scale: 1 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-4 shadow-sm sm:rounded-[2rem] sm:p-9"
          >
          {/* TYPE A: Zvol správný překlad */}
          {activeEightType === 'A_choice' && currentEntry && (
            <div className="space-y-6">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.chooseCorrectTranslation}
              </p>

              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-5 sm:gap-4 sm:pb-6">
                <span className="mx-auto min-w-0 break-words text-center text-2xl font-bold leading-tight text-[#111815] sm:text-[2.4rem]">
                  {currentEntry.item.term}
                </span>
                <button
                  type="button"
                  onClick={() => speakItemTerm(currentEntry.item)}
                  aria-label={`${t.practice.pronounce} ${currentEntry.item.term}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] transition-colors hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {typeAOptions.map((option) => {
                  const isCorrectOpt =
                    option.trim().toLowerCase() ===
                    currentEntry.item.translation.trim().toLowerCase();
                  const isPicked = selectedChoice === option;
                  const showStealth = effectiveAutoHint && isCorrectOpt && !choiceFeedback;

                  let btnClass =
                    'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed] hover:bg-[#ede9fe]';
                  if (choiceFeedback) {
                    if (isCorrectOpt) {
                      btnClass = 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]';
                    } else if (isPicked) {
                      btnClass = 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]';
                    } else {
                      btnClass = 'border-transparent bg-[#f5f6f4] text-[#5f6b65]/45';
                    }
                  } else if (showStealth) {
                    btnClass = 'border-[#15803d]/60 border-dashed bg-[#dcfce7]/50 text-[#0e3b2c]';
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={Boolean(choiceFeedback)}
                      onClick={() => handleTypeAClick(option)}
                      className={`min-h-[52px] rounded-2xl border-[1.5px] px-4 py-3 text-center text-sm font-semibold transition-all active:scale-[0.99] sm:text-base ${btnClass}`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE B: Vyber správně napsané slovo */}
          {activeEightType === 'B_spelling' && currentEntry && (
            <div className="space-y-6">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.chooseCorrectSpelling}
              </p>

              <div className="border-b border-[#e2e6e3] pb-5 text-center sm:pb-6">
                <p className="break-words text-2xl font-bold leading-tight text-[#111815] sm:text-[2.4rem]">
                  {currentEntry.item.translation}
                </p>
              </div>

              <div className="space-y-3">
                {typeBOptions.map((option) => {
                  const isCorrectOpt =
                    option.trim().toLowerCase() ===
                    currentEntry.item.term.trim().toLowerCase();
                  const isPicked = selectedChoice === option;
                  const showStealth = effectiveAutoHint && isCorrectOpt && !choiceFeedback;

                  let btnClass =
                    'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed] hover:bg-[#ede9fe]';
                  if (choiceFeedback) {
                    if (isCorrectOpt) {
                      btnClass = 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]';
                    } else if (isPicked) {
                      btnClass = 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]';
                    } else {
                      btnClass = 'border-transparent bg-[#f5f6f4] text-[#5f6b65]/45';
                    }
                  } else if (showStealth) {
                    btnClass = 'border-[#15803d]/60 border-dashed bg-[#dcfce7]/50 text-[#0e3b2c]';
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={Boolean(choiceFeedback)}
                      onClick={() => handleTypeBClick(option)}
                      className={`min-h-[54px] w-full rounded-2xl border-[1.5px] px-5 py-3.5 text-center text-base font-semibold transition-all active:scale-[0.99] sm:text-lg ${btnClass}`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE C: Najdi všechny dvojice (Pexeso) */}
          {activeEightType === 'C_pexeso' && (
            <div className="space-y-5">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.findAllPairs}
              </p>

              <div
                className={`grid gap-2.5 sm:gap-3 ${
                  pairRoundItems.length <= 2
                    ? 'grid-cols-2'
                    : pairRoundItems.length === 3
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {pairRoundItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedTopId === it.id;
                  const isWrong = wrongPairIds?.[0] === it.id;
                  const isFlipped = isMatched || isSelected || isWrong;

                  return (
                    <PexesoFlipTile
                      key={`pex-top-${it.id}`}
                      label={it.term}
                      isFlipped={isFlipped}
                      isMatched={isMatched}
                      isWrong={isWrong}
                      isSelected={isSelected}
                      onClick={() => handlePairTileTap('top', it.id)}
                    />
                  );
                })}
              </div>

              <div
                className={`grid gap-2.5 sm:gap-3 ${
                  pairRoundItems.length <= 2
                    ? 'grid-cols-2'
                    : pairRoundItems.length === 3
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {pairBottomItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedBottomId === it.id;
                  const isWrong = wrongPairIds?.[1] === it.id;
                  const isFlipped = isMatched || isSelected || isWrong;
                  const isStealthHint =
                    effectiveAutoHint && selectedTopId === it.id && !isMatched;

                  return (
                    <PexesoFlipTile
                      key={`pex-bot-${it.id}`}
                      label={it.translation}
                      isFlipped={isFlipped}
                      isMatched={isMatched}
                      isWrong={isWrong}
                      isSelected={isSelected}
                      isStealthHint={isStealthHint}
                      onClick={() => handlePairTileTap('bottom', it.id)}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE D: Označ správný pár */}
          {activeEightType === 'D_pairs' && (
            <div className="space-y-5">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.matchCorrectPair}
              </p>

              <div className="space-y-2.5">
                {pairRoundItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedTopId === it.id;
                  const isWrong = wrongPairIds?.[0] === it.id;

                  return (
                    <button
                      key={`pair-top-${it.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handlePairTileTap('top', it.id)}
                      className={`min-h-[48px] w-full rounded-2xl border-[1.5px] px-4 py-2.5 text-center text-sm font-semibold transition-all ${
                        isMatched
                          ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c] opacity-55'
                          : isWrong
                            ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                            : isSelected
                              ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
                              : 'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed]'
                      }`}
                    >
                      {it.translation}
                    </button>
                  );
                })}
              </div>

              <div className="h-px bg-[#e2e6e3]" />

              <div className="space-y-2.5">
                {pairBottomItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedBottomId === it.id;
                  const isWrong = wrongPairIds?.[1] === it.id;
                  const isStealthHint =
                    effectiveAutoHint && selectedTopId === it.id && !isMatched;

                  return (
                    <div key={`pair-bot-${it.id}`} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isMatched}
                        onClick={() => handlePairTileTap('bottom', it.id)}
                        className={`min-h-[48px] flex-1 rounded-2xl border-[1.5px] px-4 py-2.5 text-center text-sm font-semibold transition-all ${
                          isMatched
                            ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c] opacity-55'
                            : isWrong
                              ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                              : isSelected
                                ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
                                : isStealthHint
                                  ? 'border-[#15803d]/60 border-dashed bg-[#dcfce7]/50 text-[#0e3b2c]'
                                  : 'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed]'
                        }`}
                      >
                        {it.term}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakItemTerm(it)}
                        aria-label={`${t.practice.pronounce} ${it.term}`}
                        className="inline-flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl bg-[#dcfce7] text-[#0e3b2c] transition-colors hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE E: Doplň chybějící písmena */}
          {activeEightType === 'E_missing_letters' && currentEntry && typeEPuzzle && (
            <div className="space-y-6">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.fillMissingLetters}
              </p>

              <div className="border-b border-[#e2e6e3] pb-5 text-center">
                <p className="break-words text-2xl font-bold leading-tight text-[#111815] sm:text-[2.2rem]">
                  {currentEntry.item.translation}
                </p>
              </div>

              <div
                className={`flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-4 tabular-nums text-xl font-bold sm:px-5 sm:py-5 sm:text-3xl ${
                  missingFeedback === 'correct'
                    ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]'
                    : missingFeedback === 'wrong'
                      ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                      : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#111815]'
                }`}
              >
                {typeEPuzzle.slots.map((slot) => {
                  if (slot.expectedChar === ' ') {
                    return <span key={slot.index} className="w-3" />;
                  }
                  if (!slot.isBlank) {
                    return <span key={slot.index}>{slot.expectedChar}</span>;
                  }
                  const blankPos = typeEPuzzle.blankIndices.indexOf(slot.index);
                  const chosenId = filledLetterIds[blankPos];
                  const isNextCursor = blankPos === filledLetterIds.length;
                  const chosenChar = chosenId
                    ? typeEPuzzle.letterBank.find((b) => b.id === chosenId)?.char ?? '_'
                    : '_';
                  return (
                    <span
                      key={slot.index}
                      className={`inline-flex min-w-[26px] justify-center border-b-2 px-1 ${
                        chosenId
                          ? 'border-[#15803d] text-[#15803d]'
                          : isNextCursor
                            ? 'border-[#7c3aed] text-[#7c3aed]'
                            : 'border-[#5f6b65]/35 text-[#5f6b65]/45'
                      }`}
                    >
                      {chosenChar}
                    </span>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {typeEPuzzle.letterBank.map((tile) => {
                  const used = filledLetterIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used || Boolean(missingFeedback)}
                      onClick={() => handleMissingLetterTap(tile.id)}
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl border text-lg font-bold transition-all ${
                        used
                          ? 'border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65]/30 opacity-45'
                          : 'border-[#e2e6e3] bg-[#ffffff] text-[#111815] hover:border-[#7c3aed] hover:bg-[#ede9fe] hover:text-[#4c1d95] active:scale-95'
                      }`}
                    >
                      {tile.char}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={filledLetterIds.length === 0 || Boolean(missingFeedback)}
                  onClick={() => setFilledLetterIds((prev) => prev.slice(0, -1))}
                  aria-label={t.practice.backspace}
                  className="btn-pill-outline flex h-12 items-center justify-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-35"
                >
                  <Delete className="h-4 w-4" />
                  <span>{t.practice.clearWord}</span>
                </button>
              </div>
            </div>
          )}

          {/* TYPE F: Co je na obrázku? (strictly words with custom uploaded images) */}
          {activeEightType === 'F_visual' && activeExerciseEntry && typeFCue && (
            <form onSubmit={handleTypingSubmit} className="space-y-5">
              <div className="space-y-1 text-center">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                  {t.practice.whatsInPicture}
                </p>
                <p
                  data-testid="visual-target-lang-prompt"
                  className="text-sm font-bold text-[#0e3b2c]"
                >
                  {
                    getTargetLanguagePromptInstruction(
                      resolveLang(activeExerciseEntry.item),
                      uiLanguage
                    ).label
                  }
                </p>
              </div>

              <VisualAssetCard
                assetId={typeFCue.assetId}
                customImageUrl={activeExerciseEntry.item.imageUrl}
                categoryLabel={
                  uiLanguage === 'cs' ? typeFCue.categoryLabelCs : typeFCue.categoryLabelEn
                }
                meaningLabel={activeExerciseEntry.item.translation}
                hasConcreteVisual={typeFCue.hasConcreteVisual}
                revealHint={revealVisualHint}
                onToggleHint={() => setRevealVisualHint(true)}
                showHintButtonLabel={t.practice.visualRevealHint}
              />

              <p className="text-center text-xs font-medium text-[#5f6b65]">
                {t.practice.startsWith} „{activeExerciseEntry.item.term.slice(0, 2)}…“
              </p>
              {effectiveAutoHint && (
                <p className="text-center text-xs font-bold text-[#15803d]">
                  {activeExerciseEntry.item.term}
                </p>
              )}

              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                disabled={Boolean(translateResult)}
                placeholder={t.practice.typePlaceholder}
                autoFocus
                className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3.5 text-center text-base font-semibold text-[#111815] placeholder:text-[#5f6b65]/50 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] sm:px-5 sm:py-4 sm:text-xl"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]'
                      : 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+${currentBasePoints} b.)`
                    : `${t.practice.expected}: ${activeExerciseEntry.item.term}`}
                </div>
              )}

              <button
                type="submit"
                className="btn-pill-forest min-h-[48px] w-full text-xs font-semibold uppercase tracking-[0.12em]"
              >
                {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
              </button>
            </form>
          )}

          {/* TYPE G: Přelož (Exact keyboard typing) */}
          {activeEightType === 'G_typing' && currentEntry && (
            <form onSubmit={handleTypingSubmit} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5f6b65]">
                <span>{t.practice.typeCorrectTranslation}</span>
                <button
                  type="button"
                  onClick={onToggleDiacritics}
                  className="min-h-[44px] rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-1.5 text-[11px] font-semibold text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:text-[#111815] sm:min-h-[36px] sm:text-[10px]"
                >
                  {t.practice.accents}: {diacriticsLenient ? t.practice.lenient : t.practice.strict}
                </button>
              </div>

              <div className="border-b border-[#e2e6e3] pb-5 pt-2 text-center sm:pb-6">
                <p className="break-words text-2xl font-bold leading-tight text-[#111815] sm:text-[2.4rem]">
                  {currentEntry.item.translation}
                </p>
                {effectiveAutoHint && (
                  <p className="mt-2 text-xs font-bold text-[#15803d]">
                    {currentEntry.item.term}
                  </p>
                )}
              </div>

              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                disabled={Boolean(translateResult)}
                placeholder={t.practice.typePlaceholder}
                autoFocus
                className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3.5 text-center text-base font-semibold text-[#111815] placeholder:text-[#5f6b65]/50 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] sm:px-5 sm:py-4 sm:text-xl"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]'
                      : 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+${currentBasePoints} b.)`
                    : `${t.practice.expected}: ${currentEntry.item.term}`}
                </div>
              )}

              <button
                type="submit"
                className="btn-pill-forest min-h-[48px] w-full text-xs font-semibold uppercase tracking-[0.12em]"
              >
                {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
              </button>
            </form>
          )}

          {/* TYPE H: Vyslechni a napiš (TTS foreign listening + typing) */}
          {activeEightType === 'H_listening' && currentEntry && (
            <form onSubmit={handleTypingSubmit} className="space-y-5">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.listenAndTypePrompt}
              </p>

              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-5 sm:p-7">
                <button
                  type="button"
                  onClick={() => speakItemTerm(currentEntry.item)}
                  aria-label={`${t.practice.pronounce} ${currentEntry.item.term}`}
                  className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] shadow-sm transition-all hover:scale-105 hover:bg-[#0e3b2c] hover:text-[#ffffff] active:scale-95"
                >
                  <Volume2 className="h-8 w-8" />
                </button>
                <span className="mt-3 text-xs font-semibold text-[#5f6b65]">
                  {t.practice.playAudio} ({resolveLang(currentEntry.item)})
                </span>
                {effectiveAutoHint && (
                  <span className="mt-1.5 text-xs font-bold text-[#15803d]">
                    {currentEntry.item.term}
                  </span>
                )}
              </div>

              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                disabled={Boolean(translateResult)}
                placeholder={t.practice.typePlaceholder}
                autoFocus
                className="w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3.5 text-center text-base font-semibold text-[#111815] placeholder:text-[#5f6b65]/50 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] sm:px-5 sm:py-4 sm:text-xl"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c]'
                      : 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+${currentBasePoints} b.)`
                    : `${t.practice.expected}: ${currentEntry.item.term} (${currentEntry.item.translation})`}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="submit"
                  className="btn-pill-forest min-h-[48px] w-full text-xs font-semibold uppercase tracking-[0.12em]"
                >
                  {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
                </button>

                {!translateResult && (
                  <button
                    type="button"
                    onClick={handleCantListenSkip}
                    className="btn-pill-outline min-h-[44px] w-full text-xs font-semibold"
                  >
                    {t.practice.cantListenNow}
                  </button>
                )}
              </div>
            </form>
          )}
          </motion.div>
        </div>
      </div>

      {/* 3. BOTTOM CONTROL BAR */}
      <footer className="mx-auto mt-5 w-full max-w-[680px] space-y-3 sm:mt-6 sm:space-y-3.5">
        <div className="flex justify-center">
          {isFirstCompletionMode ? (
            <div
              data-testid="first-completion-locked-notice"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#ede9fe] px-4 py-2 text-center text-xs font-bold text-[#4c1d95] sm:px-5"
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t.practice.firstCompletionLocked}</span>
            </div>
          ) : (
            <LayoutGroup id={diffGroupId}>
              <div
                role="group"
                aria-label={t.dashboard.difficultyLabel}
                className="flex w-full max-w-[380px] items-center gap-1.5 rounded-full border border-[#e2e6e3] bg-[#ffffff] p-1 sm:inline-flex sm:w-auto sm:max-w-none"
              >
                <button
                  type="button"
                  data-testid="slider-1pt"
                  aria-pressed={difficulty === '1pt'}
                  onClick={() => handleSwitchDifficulty('1pt')}
                  className={`relative min-h-[44px] flex-1 overflow-hidden rounded-full px-3 py-1.5 text-center text-xs font-bold tracking-wide transition-colors sm:flex-none sm:px-5 ${
                    difficulty === '1pt'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {difficulty === '1pt' && (
                    <SlidingPill
                      layoutId={`${diffGroupId}-pill`}
                      activeColor="#15803d"
                      className="rounded-full"
                    />
                  )}
                  <span className="relative z-10">{t.practice.sliderOnePtGames}</span>
                </button>
                <button
                  type="button"
                  data-testid="slider-2pt"
                  aria-pressed={difficulty === '2pt'}
                  onClick={() => handleSwitchDifficulty('2pt')}
                  className={`relative min-h-[44px] flex-1 overflow-hidden rounded-full px-3 py-1.5 text-center text-xs font-bold tracking-wide transition-colors sm:flex-none sm:px-5 ${
                    difficulty === '2pt'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {difficulty === '2pt' && (
                    <SlidingPill
                      layoutId={`${diffGroupId}-pill`}
                      activeColor="#7c3aed"
                      className="rounded-full"
                    />
                  )}
                  <span className="relative z-10">{t.practice.sliderTwoPtsTyping}</span>
                </button>
              </div>
            </LayoutGroup>
          )}
        </div>

        <AnimatePresence initial={false}>
          {saveBlockedWarning && !canSaveAndExit && (
            <motion.div
              key="save-exit-locked-warn"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={ACCORDION_TRANSITION}
              className="overflow-hidden"
            >
              <div
                data-testid="save-exit-locked-warning"
                role="alert"
                className="rounded-2xl border border-[#dc2626]/30 bg-[#fef2f2] p-4 text-xs text-[#991b1b] sm:flex sm:items-center sm:justify-between sm:gap-4"
              >
                <p className="font-semibold leading-relaxed">
                  {t.practice.saveExitLockedWarning}
                </p>
                <button
                  type="button"
                  data-testid="exit-without-saving-btn"
                  onClick={handleExitWithoutSaving}
                  className="mt-3 inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-full border border-[#dc2626]/40 bg-[#ffffff] px-4 py-1.5 text-xs font-bold text-[#dc2626] transition-colors hover:bg-[#dc2626] hover:text-[#ffffff] sm:mt-0"
                >
                  {t.practice.exitWithoutSavingBtn}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={exitingSave}
            onClick={handleSaveAndExit}
            data-testid="save-and-exit-btn"
            className={`flex min-h-[50px] flex-1 items-center justify-between px-5 text-xs font-bold uppercase tracking-[0.08em] disabled:opacity-60 sm:px-6 sm:text-sm ${
              canSaveAndExit
                ? 'btn-save-exit-glow text-[#ffffff]'
                : 'rounded-full border border-[#e2e6e3] bg-[#e2e6e3]/75 text-[#5f6b65] transition-colors hover:border-[#7c3aed]/40 hover:text-[#111815]'
            }`}
          >
            <DoorOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.practice.saveAndExit}</span>
            {canSaveAndExit ? (
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
          </button>

          {!canSaveAndExit && (
            <button
              type="button"
              onClick={handleExitWithoutSaving}
              data-testid="exit-without-saving-secondary"
              className="btn-pill-outline inline-flex min-h-[46px] shrink-0 items-center justify-center px-4 text-xs font-semibold text-[#5f6b65] hover:text-[#dc2626]"
            >
              {t.practice.exitWithoutSavingBtn}
            </button>
          )}
        </div>
      </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
