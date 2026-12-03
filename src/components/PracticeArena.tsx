import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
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
import { AnimatePresence, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type {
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
  buildMatchRounds,
  buildMissingLettersPuzzle,
  buildSpellingDistractors,
  buildTypeAOptions,
  evaluateAnswerPoints,
  evaluateTranslation,
  getPointsPerCorrectAnswer,
  getPracticeModeCycle,
  getStreakMilestoneBonus,
  resolveVisualPromptCue,
  type TranslateCheckResult,
} from '../utils/learningEngine';
import { playTone, resolveTtsPayload, speakWord } from '../utils/sound';
import { isOwnerEmail } from '../utils/roles';
import { LexiMascot } from './LexiMascot';

interface PracticeArenaProps {
  user: Profile;
  pkg: VocabPackage;
  items: VocabItem[];
  packageLangMap?: Record<string, string>;
  isMistakeDrill?: boolean;
  isFirstCompletion?: boolean;
  initialMode: ExerciseMode;
  initialEightType?: EightModeType;
  answerStreak: number;
  onAnswerStreakChange: (nextStreak: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  autoPlayAudio: boolean;
  onToggleAutoPlayAudio: () => void;
  diacriticsLenient: boolean;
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

interface PracticeQueueEntry {
  item: VocabItem;
  attemptCount: number;
}

export const PracticeArena: React.FC<PracticeArenaProps> = ({
  user,
  pkg,
  items,
  packageLangMap,
  isMistakeDrill = false,
  isFirstCompletion = false,
  initialMode,
  initialEightType,
  answerStreak,
  onAnswerStreakChange,
  soundEnabled,
  onToggleSound,
  autoPlayAudio,
  onToggleAutoPlayAudio,
  diacriticsLenient,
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

  const [difficulty, setDifficulty] = useState<PracticeDifficulty>(initialDifficulty);
  const [stepIndex, setStepIndex] = useState(0);
  const [forcedEightType, setForcedEightType] = useState<EightModeType | null>(
    initialEightType ?? null
  );
  const [cantListenSkippedOnce, setCantListenSkippedOnce] = useState(false);

  const [queue, setQueue] = useState<PracticeQueueEntry[]>(() =>
    items.map((item) => ({ item, attemptCount: 0 }))
  );

  const [totalMastered, setTotalMastered] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [sessionBonusPoints, setSessionBonusPoints] = useState(0);
  const [maxStreakInSession, setMaxStreakInSession] = useState(answerStreak);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [exitingSave, setExitingSave] = useState(false);
  const [milestoneBanner, setMilestoneBanner] = useState<MilestoneBannerState | null>(null);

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

  const streakRef = useRef<number>(answerStreak);
  const persistedPointsRef = useRef<number>(0);
  const todayRecordedRef = useRef<number>(0);
  const finalizedRef = useRef<boolean>(false);
  const bannerTimerRef = useRef<number | null>(null);
  const clickTimestampsRef = useRef<number[]>([]);
  const pressTimerRef = useRef<number | null>(null);
  const missedInSessionRef = useRef<Set<string>>(new Set());
  const pendingAutoplayRef = useRef(false);
  const autoPlayRef = useRef(autoPlayAudio);
  const soundRef = useRef(soundEnabled);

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
      if (bannerTimerRef.current !== null) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const currentEntry = queue[0] ?? null;

  const activeCycle = useMemo(
    () => getPracticeModeCycle(isFirstCompletionMode, difficulty, items.length),
    [isFirstCompletionMode, difficulty, items.length]
  );

  const activeEightType: EightModeType = useMemo(() => {
    if (cantListenSkippedOnce) {
      return 'G_typing';
    }
    if (!isFirstCompletionMode && forcedEightType) {
      if ((forcedEightType === 'C_pexeso' || forcedEightType === 'D_pairs') && items.length < 2) {
        return 'A_choice';
      }
      return forcedEightType;
    }
    return activeCycle[stepIndex % activeCycle.length];
  }, [cantListenSkippedOnce, isFirstCompletionMode, forcedEightType, activeCycle, stepIndex, items.length]);

  const currentBasePoints = getPointsPerCorrectAnswer(isFirstCompletionMode, difficulty);

  const resolveLang = (item: VocabItem): string =>
    packageLangMap?.[item.packageId] ?? pkg.targetLang;

  const speakItemTerm = (item: VocabItem) => {
    const { text, lang } = resolveTtsPayload(item, resolveLang(item));
    speakWord(text, lang);
  };

  useEffect(() => {
    if (!autoPlayAudio || !soundEnabled) return;
    if (activeEightType === 'C_pexeso' || activeEightType === 'D_pairs') return;
    if (!currentEntry) return;
    try {
      speakItemTerm(currentEntry.item);
    } catch {
      pendingAutoplayRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentEntry?.item.id, activeEightType, autoPlayAudio, soundEnabled]);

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
    const count = activeEightType === 'C_pexeso' ? 4 : 3;
    const rounds = buildMatchRounds(
      queue.length >= 2 ? queue.map((q) => q.item) : items,
      count
    );
    const firstRound = rounds[0] ?? items.slice(0, Math.min(count, items.length));
    setPairRoundItems(firstRound);
    setPairMatchedIds(new Set());
    setSelectedTopId(null);
    setSelectedBottomId(null);
    setWrongPairIds(null);
  }, [activeEightType, stepIndex, items]);

  useEffect(() => {
    if (
      !sessionFinished &&
      activeEightType === 'H_listening' &&
      currentEntry &&
      soundEnabled
    ) {
      speakItemTerm(currentEntry.item);
    }
  }, [activeEightType, currentEntry?.item.id, stepIndex, sessionFinished]);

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
  };

  const syncTodayEarnedDelta = (totalSessionPtsNow: number) => {
    const delta = Math.max(0, totalSessionPtsNow - todayRecordedRef.current);
    if (delta > 0) {
      addTodayPoints(user.id, delta, new Date().toISOString().slice(0, 10));
      todayRecordedRef.current += delta;
    }
  };

  const finalizeSession = async (
    finalPoints: number,
    finalCorrect: number,
    finalAttempts: number,
    mastered: number
  ) => {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    setSessionFinished(true);
    playTone('complete', soundEnabled);
    syncTodayEarnedDelta(finalPoints);

    const accuracy =
      finalAttempts > 0 ? Math.round((finalCorrect / finalAttempts) * 100) : 100;
    const unsavedPoints = Math.max(0, finalPoints - persistedPointsRef.current);
    const completedItemCount = isMistakeDrill
      ? mastered
      : Math.max(mastered, items.length);

    setSavingResult(true);
    try {
      await onCompleteSession({
        packageId: pkg.id,
        pointsEarned: unsavedPoints,
        accuracy,
        masteredCount: completedItemCount,
        fallbackPackageId: items[0]?.packageId,
      });
      persistedPointsRef.current += unsavedPoints;
    } finally {
      setSavingResult(false);
    }
  };

  const handleSaveAndExit = async () => {
    setExitingSave(true);
    syncTodayEarnedDelta(sessionPoints);
    const unsaved = Math.max(0, sessionPoints - persistedPointsRef.current);
    if (!sessionFinished && unsaved > 0 && onFlushPartialPoints) {
      try {
        await onFlushPartialPoints({
          packageId: pkg.id,
          pointsEarned: unsaved,
          fallbackPackageId: items[0]?.packageId,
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

    if (wasCorrect) {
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
    completedItemIds?: string[]
  ) => {
    let nextQueue = [...queue];
    if (completedItemIds && completedItemIds.length > 0) {
      const doneSet = new Set(completedItemIds);
      nextQueue = nextQueue.filter((q) => !doneSet.has(q.item.id));
    } else if (nextQueue.length > 0) {
      const [head, ...rest] = nextQueue;
      if (wasCorrect) {
        nextQueue = rest;
      } else {
        const retry: PracticeQueueEntry = {
          item: head.item,
          attemptCount: head.attemptCount + 1,
        };
        const insertAt = Math.min(2, rest.length);
        nextQueue = [...rest.slice(0, insertAt), retry, ...rest.slice(insertAt)];
      }
    }

    setQueue(nextQueue);
    setCantListenSkippedOnce(false);
    setStepIndex((prev) => prev + 1);
    resetInteractionState();

    if (nextQueue.length === 0) {
      finalizeSession(
        stats.nextSessionPoints,
        stats.nextCorrect,
        stats.nextAttempts,
        stats.nextMastered
      );
    }
  };

  const handleSwitchDifficulty = (nextDiff: PracticeDifficulty) => {
    if (isFirstCompletionMode || nextDiff === difficulty) return;
    setDifficulty(nextDiff);
    setForcedEightType(null);
    setCantListenSkippedOnce(false);
    resetInteractionState();
  };

  const handlePracticeAgain = () => {
    missedInSessionRef.current = new Set();
    persistedPointsRef.current = 0;
    todayRecordedRef.current = 0;
    finalizedRef.current = false;
    setQueue(items.map((item) => ({ item, attemptCount: 0 })));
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
    if (!currentEntry || activeEightType !== 'F_visual') return null;
    return resolveVisualPromptCue(
      currentEntry.item.term,
      currentEntry.item.translation
    );
  }, [currentEntry, activeEightType]);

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
    if (!currentEntry || choiceFeedback) return;
    const isCorrect =
      option.trim().toLowerCase() ===
      currentEntry.item.translation.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, currentBasePoints);
    window.setTimeout(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 620);
  };

  const handleTypeBClick = (option: string) => {
    if (!currentEntry || choiceFeedback) return;
    const isCorrect =
      option.trim().toLowerCase() === currentEntry.item.term.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, currentBasePoints);
    window.setTimeout(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 620);
  };

  const handlePairTileTap = (side: 'top' | 'bottom', itemId: string) => {
    if (pairMatchedIds.has(itemId) || wrongPairIds) return;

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
          const completedIds = pairRoundItems.map((it) => it.id);
          window.setTimeout(() => {
            advanceQueueAfterItem(true, stats, completedIds);
          }, 420);
        }
      } else {
        const missedItem = pairRoundItems.find((it) => it.id === nextTop) ?? null;
        playTone('wrong', soundEnabled);
        applyAnswerScore(missedItem, false, 0);
        setWrongPairIds([nextTop, nextBottom]);
        window.setTimeout(() => {
          setWrongPairIds(null);
          setSelectedTopId(null);
          setSelectedBottomId(null);
        }, 550);
      }
    }
  };

  const handleMissingLetterTap = (tileId: string) => {
    if (!currentEntry || !typeEPuzzle || missingFeedback) return;
    if (filledLetterIds.includes(tileId)) return;

    const nextFilled = [...filledLetterIds, tileId];
    setFilledLetterIds(nextFilled);

    if (nextFilled.length === typeEPuzzle.blankIndices.length) {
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

      window.setTimeout(() => {
        advanceQueueAfterItem(isCorrect, stats);
      }, 680);
    }
  };

  const handleTypingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEntry) return;
    if (translateResult) {
      advanceQueueAfterItem(translateResult.isCorrect, {
        nextAttempts: totalAttempts,
        nextCorrect: correctAttempts,
        nextSessionPoints: sessionPoints,
        nextMastered: totalMastered,
      });
      return;
    }

    const check = evaluateTranslation(
      typedAnswer,
      currentEntry.item.term,
      diacriticsLenient
    );
    setTranslateResult(check);
    playTone(check.isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, check.isCorrect, currentBasePoints);

    if (check.isCorrect) {
      window.setTimeout(() => {
        advanceQueueAfterItem(true, stats);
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

  const progressPct = useMemo(() => {
    if (items.length === 0) return 100;
    const done = Math.max(0, items.length - queue.length);
    return Math.min(100, Math.round((done / items.length) * 100));
  }, [items.length, queue.length]);

  const liveTotalPoints =
    user.lexiPoints + Math.max(0, sessionPoints - persistedPointsRef.current);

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

  if (sessionFinished) {
    const accuracy =
      totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
    return (
      <div className="pb-safe-lg flex min-h-[100dvh] items-center justify-center bg-[#f5f6f4] px-3.5 py-8 text-[#111815] sm:px-4 sm:py-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22 }}
          className="w-full max-w-[640px] rounded-[1.75rem] border border-[#e2e6e3] bg-[#ffffff] p-5 text-center shadow-sm sm:rounded-[2rem] sm:p-10"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#dcfce7]">
            <LexiMascot variant="dark" mood="happy" className="h-11 w-11" />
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
      </div>
    );
  }

  return (
    <div className="pb-safe-lg flex min-h-[100dvh] flex-col justify-between bg-[#f5f6f4] px-3 py-4 text-[#111815] sm:px-6 sm:py-8">
      <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col space-y-4 sm:space-y-5">
        {/* 1. TOP HUD BAR */}
        <header className="flex flex-wrap items-center justify-between gap-2 rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] px-3 py-2.5 shadow-sm sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3">
          {/* Left: Reactive Mascot + Green-to-Violet Progress Bar */}
          <div className="flex min-w-[84px] flex-1 items-center gap-2 sm:gap-3">
            <LexiMascot variant="dark" mood={mascotMood} className="h-8 w-8 shrink-0" />
            <div className="h-2 w-full max-w-[160px] overflow-hidden rounded-full bg-[#f5f6f4]">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-[#15803d] to-[#7c3aed]"
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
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

        {/* Sub-info Row: Package Title · Mode Label · Points Tier · Next Milestone */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#5f6b65]">
            <span className="font-bold text-[#111815]">{pkg.title}</span>
            <span>·</span>
            <span>{t.practice.modeTypeLabels[activeEightType]}</span>
            <span>·</span>
            <span className="tabular-nums rounded-full bg-[#dcfce7] px-2 py-0.5 font-bold text-[#15803d]">
              +{currentBasePoints} b.
            </span>
          </div>
          <span className="tabular-nums text-[11px] font-medium text-[#5f6b65]">
            {t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
          </span>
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
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                autoPlayAudio ? 'bg-[#15803d]' : 'bg-[#e2e6e3]'
              }`}
            >
              <span
                className={`absolute h-3 w-3 rounded-full bg-[#ffffff] shadow-sm transition-all ${
                  autoPlayAudio ? 'left-[14px]' : 'left-[2px]'
                }`}
              />
            </span>
            <span>{t.practice.autoPlayAudio}</span>
          </button>
        </div>

        {/* Streak Milestone Celebration Banner */}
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
        </AnimatePresence>

        {/* 2. MAIN EDITORIAL EXERCISE CARD (TYPES A–H) */}
        <div className="my-auto rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-4 shadow-sm sm:rounded-[2rem] sm:p-9">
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

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                {pairRoundItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedTopId === it.id;
                  const isWrong = wrongPairIds?.[0] === it.id;
                  const isFlipped = isMatched || isSelected || isWrong;

                  return (
                    <button
                      key={`pex-top-${it.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handlePairTileTap('top', it.id)}
                      className={`min-h-[76px] break-words rounded-2xl border-[1.5px] p-2.5 text-center text-xs font-semibold transition-all sm:min-h-[84px] sm:p-3 sm:text-sm ${
                        isMatched
                          ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c] opacity-65'
                          : isWrong
                            ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                            : isSelected
                              ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
                              : 'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed]'
                      }`}
                    >
                      {isFlipped ? it.term : '?'}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                {pairBottomItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedBottomId === it.id;
                  const isWrong = wrongPairIds?.[1] === it.id;
                  const isFlipped = isMatched || isSelected || isWrong;
                  const isStealthHint =
                    effectiveAutoHint && selectedTopId === it.id && !isMatched;

                  return (
                    <button
                      key={`pex-bot-${it.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handlePairTileTap('bottom', it.id)}
                      className={`min-h-[76px] break-words rounded-2xl border-[1.5px] p-2.5 text-center text-xs font-semibold transition-all sm:min-h-[84px] sm:p-3 sm:text-sm ${
                        isMatched
                          ? 'border-[#15803d] bg-[#dcfce7] text-[#0e3b2c] opacity-65'
                          : isWrong
                            ? 'border-[#dc2626] bg-[#fee2e2] text-[#dc2626]'
                            : isSelected
                              ? 'border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
                              : isStealthHint
                                ? 'border-[#15803d]/60 border-dashed bg-[#dcfce7]/50 text-[#0e3b2c]'
                                : 'border-transparent bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed]'
                      }`}
                    >
                      {isFlipped ? it.translation : '?'}
                    </button>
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

          {/* TYPE F: Co je na obrázku? */}
          {activeEightType === 'F_visual' && currentEntry && typeFCue && (
            <form onSubmit={handleTypingSubmit} className="space-y-5">
              <p className="text-center text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
                {t.practice.whatsInPicture}
              </p>

              <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-4 text-center sm:p-6">
                <span
                  className="text-5xl leading-none sm:text-6xl"
                  role="img"
                  aria-label={currentEntry.item.translation}
                >
                  {typeFCue.emoji}
                </span>
                <p className="mt-4 break-words text-2xl font-bold text-[#111815] sm:text-3xl">
                  {currentEntry.item.translation}
                </p>
                <p className="mt-1.5 text-xs font-medium text-[#5f6b65]">
                  {t.practice.startsWith} „{currentEntry.item.term.slice(0, 2)}…“
                </p>
                {effectiveAutoHint && (
                  <p className="mt-1.5 text-xs font-bold text-[#15803d]">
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
                className={`min-h-[44px] flex-1 rounded-full px-3 py-1.5 text-center text-xs font-bold tracking-wide transition-all sm:flex-none sm:px-5 ${
                  difficulty === '1pt'
                    ? 'bg-[#15803d] text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {t.practice.sliderOnePtGames}
              </button>
              <button
                type="button"
                data-testid="slider-2pt"
                aria-pressed={difficulty === '2pt'}
                onClick={() => handleSwitchDifficulty('2pt')}
                className={`min-h-[44px] flex-1 rounded-full px-3 py-1.5 text-center text-xs font-bold tracking-wide transition-all sm:flex-none sm:px-5 ${
                  difficulty === '2pt'
                    ? 'bg-[#7c3aed] text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {t.practice.sliderTwoPtsTyping}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={exitingSave}
          onClick={handleSaveAndExit}
          data-testid="save-and-exit-btn"
          className="btn-pill-outline flex min-h-[48px] w-full items-center justify-between px-5 text-xs font-semibold tracking-wide disabled:opacity-60 sm:px-6 sm:text-sm"
        >
          <DoorOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.practice.saveAndExit}</span>
          <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
};
