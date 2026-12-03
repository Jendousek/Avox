import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Delete,
  DoorOpen,
  RotateCcw,
  Save,
  Sparkles,
  ThumbsUp,
  Trophy,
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
  getStreakMilestoneBonus,
  resolveVisualPromptCue,
  type TranslateCheckResult,
} from '../utils/learningEngine';
import { isOwnerEmail } from '../utils/roles';
import { playTone, resolveTtsPayload, speakWord } from '../utils/sound';

interface PracticeArenaProps {
  user: Profile;
  pkg: VocabPackage;
  items: VocabItem[];
  packageLangMap?: Record<string, string>;
  isMistakeDrill?: boolean;
  initialMode: ExerciseMode;
  initialEightType?: EightModeType;
  answerStreak: number;
  onAnswerStreakChange: (nextStreak: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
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

const ONE_PT_SINGLE_CYCLE: EightModeType[] = [
  'A_choice',
  'B_spelling',
  'E_missing_letters',
  'F_visual',
  'C_pexeso',
  'D_pairs',
];

const TWO_PT_CYCLE: EightModeType[] = ['G_typing', 'H_listening'];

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
  initialMode,
  initialEightType,
  answerStreak,
  onAnswerStreakChange,
  soundEnabled,
  onToggleSound,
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

  const initialDifficulty: PracticeDifficulty =
    initialEightType === 'G_typing' ||
    initialEightType === 'H_listening' ||
    initialMode === 'smart_translate'
      ? '2pt'
      : '1pt';

  const [difficulty, setDifficulty] = useState<PracticeDifficulty>(initialDifficulty);
  const [stepIndex, setStepIndex] = useState(0);
  const [forcedEightType, setForcedEightType] = useState<EightModeType | null>(
    initialEightType ?? null
  );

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

  // Type A & B choice state
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [choiceFeedback, setChoiceFeedback] = useState<'correct' | 'wrong' | null>(null);

  // Type C (Pexeso) & Type D (Pairs) state
  const [pairRoundItems, setPairRoundItems] = useState<VocabItem[]>([]);
  const [pairMatchedIds, setPairMatchedIds] = useState<Set<string>>(new Set());
  const [selectedTopId, setSelectedTopId] = useState<string | null>(null);
  const [selectedBottomId, setSelectedBottomId] = useState<string | null>(null);
  const [wrongPairIds, setWrongPairIds] = useState<[string, string] | null>(null);

  // Type E (Missing Letters) state
  const [filledLetterIds, setFilledLetterIds] = useState<string[]>([]);
  const [missingFeedback, setMissingFeedback] = useState<'correct' | 'wrong' | null>(null);

  // Type F, G, H (Typing / Visual / Listening) state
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

  // Resolve active 8-mode exercise type based on difficulty slider & step
  const activeEightType: EightModeType = useMemo(() => {
    if (difficulty === '2pt') {
      if (forcedEightType === 'G_typing' || forcedEightType === 'H_listening') {
        return forcedEightType;
      }
      return TWO_PT_CYCLE[stepIndex % TWO_PT_CYCLE.length];
    }
    if (forcedEightType && ONE_PT_SINGLE_CYCLE.includes(forcedEightType)) {
      if ((forcedEightType === 'C_pexeso' || forcedEightType === 'D_pairs') && items.length < 2) {
        return 'A_choice';
      }
      return forcedEightType;
    }
    // Filter out C_pexeso/D_pairs when fewer than 2 items exist
    const cycle =
      items.length >= 2
        ? ONE_PT_SINGLE_CYCLE
        : (['A_choice', 'B_spelling', 'E_missing_letters', 'F_visual'] as EightModeType[]);
    return cycle[stepIndex % cycle.length];
  }, [difficulty, forcedEightType, stepIndex, items.length]);

  const resolveLang = (item: VocabItem): string =>
    packageLangMap?.[item.packageId] ?? pkg.targetLang;

  const speakItemTerm = (item: VocabItem) => {
    const { text, lang } = resolveTtsPayload(item, resolveLang(item));
    speakWord(text, lang);
  };

  // Setup Pexeso (Type C) or Pairs (Type D) round items whenever entering C or D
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

  // Auto-speak foreign term when entering Type H (Listening)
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
    setSavingResult(true);
    try {
      await onCompleteSession({
        packageId: pkg.id,
        pointsEarned: unsavedPoints,
        accuracy,
        masteredCount: mastered,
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
        // Proceed to exit cleanly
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
    setStepIndex((prev) => prev + 1);
    // Keep forcedEightType only if not cleared, or cycle smoothly after first item if desired?
    // When launched from QuickGames, keep the chosen game type unless user flips the bottom slider!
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

  // Switch difficulty mid-session via bottom slider (1 Bod <-> 2 Body)
  const handleSwitchDifficulty = (nextDiff: PracticeDifficulty) => {
    if (nextDiff === difficulty) return;
    setDifficulty(nextDiff);
    setForcedEightType(null);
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
    resetInteractionState();
  };

  // Memoized puzzle generators for current card
  const typeAOptions = useMemo(() => {
    if (!currentEntry || activeEightType !== 'A_choice') return [];
    return buildTypeAOptions(
      currentEntry.item,
      items,
      currentEntry.attemptCount + stepIndex,
      5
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

  // Shuffled bottom cards for Type C (Pexeso) & Type D (Pairs)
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

  // Type A handler
  const handleTypeAClick = (option: string) => {
    if (!currentEntry || choiceFeedback) return;
    const isCorrect =
      option.trim().toLowerCase() ===
      currentEntry.item.translation.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, 1);
    window.setTimeout(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 650);
  };

  // Type B handler
  const handleTypeBClick = (option: string) => {
    if (!currentEntry || choiceFeedback) return;
    const isCorrect =
      option.trim().toLowerCase() === currentEntry.item.term.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, isCorrect, 1);
    window.setTimeout(() => {
      advanceQueueAfterItem(isCorrect, stats);
    }, 650);
  };

  // Type C (Pexeso) & Type D (Pairs) tap handler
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
        const stats = applyAnswerScore(matchedItem, true, 1);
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

  // Type E (Missing letters) tile tap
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
      const stats = applyAnswerScore(currentEntry.item, isCorrect, 1);

      window.setTimeout(() => {
        advanceQueueAfterItem(isCorrect, stats);
      }, 700);
    }
  };

  // Type F, G, H submit handler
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

    const basePts = activeEightType === 'F_visual' ? 1 : 2;
    const check = evaluateTranslation(
      typedAnswer,
      currentEntry.item.term,
      diacriticsLenient
    );
    setTranslateResult(check);
    playTone(check.isCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(currentEntry.item, check.isCorrect, basePts);

    if (check.isCorrect) {
      window.setTimeout(() => {
        advanceQueueAfterItem(true, stats);
      }, 580);
    }
  };

  // Type H: "Teď nemůžu poslouchat" -> skips listening without breaking streak & switches to typing
  const handleCantListenSkip = () => {
    if (activeEightType !== 'H_listening') return;
    setForcedEightType('G_typing');
    resetInteractionState();
  };

  // Owner stealth trigger on top points counter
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

  if (sessionFinished) {
    const accuracy =
      totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
    return (
      <div className="bg-honeycomb flex min-h-screen items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-xl rounded-3xl border border-black/[0.08] bg-white p-8 text-center shadow-xl dark:border-white/[0.1] dark:bg-[#111827]"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Check className="h-7 w-7 stroke-[2.5]" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
            {t.practice.sessionComplete}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {pkg.title} · {savingResult ? t.practice.syncingProgress : t.practice.progressSaved}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {t.practice.unlimitedRepeatsHint}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-4 border-y border-black/[0.06] py-5 sm:grid-cols-4 dark:border-white/[0.08]">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-[#2563c9] dark:text-blue-400">
                +{sessionPoints}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.practice.lexiPoints}
              </p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                +{sessionBonusPoints}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.practice.streakBonusLabel}
              </p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.practice.accuracy}
              </p>
            </div>
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-amber-600 dark:text-amber-400">
                {Math.max(answerStreak, maxStreakInSession)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.practice.peakCombo}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handlePracticeAgain}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2563c9] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.practice.practiceAgain}</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-2xl border border-black/[0.1] bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
            >
              {t.practice.backToDashboard}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="bg-honeycomb flex min-h-screen flex-col justify-between px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col space-y-4">
        {/* 1. HORNÍ TMAVÝ INFO BAR */}
        <header className="flex items-center justify-between gap-3 rounded-2xl bg-[#161922] px-4 py-3 text-white shadow-lg">
          {/* Left: Trophy + Progress bar */}
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Trophy className="h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="h-2.5 w-full max-w-[140px] overflow-hidden rounded-full bg-white/15">
              <motion.div
                className="h-full rounded-full bg-emerald-400"
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            </div>
          </div>

          {/* Center: Live Total LexiPoints (with Owner stealth trigger) */}
          <div
            onClick={ownerEligible ? handleExercisePointsClick : undefined}
            onTouchStart={ownerEligible ? handleExerciseTouchStart : undefined}
            onTouchEnd={ownerEligible ? handleExerciseTouchEnd : undefined}
            onTouchCancel={ownerEligible ? handleExerciseTouchEnd : undefined}
            data-testid="practice-lexipoints"
            className="select-none text-center font-mono-tabular text-sm sm:text-base font-bold text-emerald-400"
          >
            <span data-testid="practice-total-points">
              {liveTotalPoints.toLocaleString('cs-CZ')} LexiPoints
            </span>
          </div>

          {/* Right: Consecutive Answer Streak + ThumbsUp + Sound toggle */}
          <div className="flex flex-1 items-center justify-end gap-2">
            <span
              data-testid="practice-streak"
              title={t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1 font-mono-tabular text-xs sm:text-sm font-bold text-white"
            >
              <span>{answerStreak}</span>
              <ThumbsUp className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            </span>

            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? t.settings.muted : t.settings.enabled}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Sub-info row: Lesson title + Mode badge + Next milestone */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <span>
            {pkg.title} · {t.practice.modeTypeLabels[activeEightType]}
          </span>
          <span className="font-mono-tabular text-amber-700 dark:text-amber-400">
            {t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
          </span>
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
              transition={{ duration: 0.14 }}
              className="flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-400 bg-amber-100 px-4 py-3 text-sm font-bold text-amber-950 shadow-sm"
            >
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
              <span>{t.practice.milestoneToast(milestoneBanner.streak, milestoneBanner.bonus)}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. HLAVNÍ HERNÍ PLOCHA (TYPES A–H) */}
        <div className="my-auto rounded-3xl border border-black/[0.08] bg-white/95 p-5 shadow-md sm:p-7 dark:border-white/[0.1] dark:bg-[#111827]">
          {/* TYPE A: Zvol správný překlad (5-6 stacked blue buttons) */}
          {activeEightType === 'A_choice' && currentEntry && (
            <div className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.chooseCorrectTranslation}
              </p>

              <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#166534] px-5 py-4 text-white shadow-sm">
                <span className="text-lg sm:text-xl font-bold tracking-tight mx-auto">
                  &gt; {currentEntry.item.term} &lt;
                </span>
                <button
                  type="button"
                  onClick={() => speakItemTerm(currentEntry.item)}
                  aria-label={`${t.practice.pronounce} ${currentEntry.item.term}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                {typeAOptions.map((option) => {
                  const isCorrectOpt =
                    option.trim().toLowerCase() ===
                    currentEntry.item.translation.trim().toLowerCase();
                  const isPicked = selectedChoice === option;
                  const showStealth = effectiveAutoHint && isCorrectOpt && !choiceFeedback;

                  let btnClass =
                    'bg-[#2563c9] hover:bg-blue-700 text-white border-transparent';
                  if (choiceFeedback) {
                    if (isCorrectOpt) {
                      btnClass = 'bg-emerald-600 text-white border-emerald-400';
                    } else if (isPicked) {
                      btnClass = 'bg-red-600 text-white border-red-400';
                    } else {
                      btnClass = 'bg-slate-200 text-slate-500 border-transparent';
                    }
                  } else if (showStealth) {
                    btnClass = 'bg-[#2563c9] text-white ring-2 ring-amber-300';
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={Boolean(choiceFeedback)}
                      onClick={() => handleTypeAClick(option)}
                      className={`w-full min-h-[48px] rounded-2xl border px-4 py-3 text-center text-sm sm:text-base font-bold shadow-xs transition-all active:scale-[0.99] ${btnClass}`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE B: Vyber správně napsané slovo (Pravopis / Chytáky) */}
          {activeEightType === 'B_spelling' && currentEntry && (
            <div className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.chooseCorrectSpelling}
              </p>

              <div className="rounded-2xl border border-slate-200 bg-slate-100 px-5 py-5 text-center dark:border-slate-700 dark:bg-slate-800">
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {currentEntry.item.translation}
                </p>
              </div>

              <div className="space-y-2.5">
                {typeBOptions.map((option) => {
                  const isCorrectOpt =
                    option.trim().toLowerCase() ===
                    currentEntry.item.term.trim().toLowerCase();
                  const isPicked = selectedChoice === option;
                  const showStealth = effectiveAutoHint && isCorrectOpt && !choiceFeedback;

                  let btnClass = 'bg-[#2563c9] hover:bg-blue-700 text-white';
                  if (choiceFeedback) {
                    if (isCorrectOpt) {
                      btnClass = 'bg-emerald-600 text-white';
                    } else if (isPicked) {
                      btnClass = 'bg-red-600 text-white';
                    } else {
                      btnClass = 'bg-slate-200 text-slate-500';
                    }
                  } else if (showStealth) {
                    btnClass = 'bg-[#2563c9] text-white ring-2 ring-amber-300';
                  }

                  return (
                    <button
                      key={option}
                      type="button"
                      disabled={Boolean(choiceFeedback)}
                      onClick={() => handleTypeBClick(option)}
                      className={`w-full min-h-[52px] rounded-2xl px-4 py-3 text-center text-base font-bold shadow-xs transition-all active:scale-[0.99] ${btnClass}`}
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
            <div className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.findAllPairs}
              </p>

              {/* Top row: 4 teal-blue ? cards (foreign term) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
                      className={`min-h-[82px] rounded-2xl p-2.5 text-center text-xs sm:text-sm font-bold text-white shadow-xs transition-all ${
                        isMatched
                          ? 'bg-emerald-600 opacity-50'
                          : isWrong
                            ? 'bg-red-600'
                            : isSelected
                              ? 'bg-[#0891b2] ring-3 ring-amber-300'
                              : 'bg-[#0e7490] hover:bg-[#0891b2]'
                      }`}
                    >
                      {isFlipped ? it.term : '?'}
                    </button>
                  );
                })}
              </div>

              {/* Bottom row: 4 deep-blue ? cards (Czech translation) */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {pairBottomItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedBottomId === it.id;
                  const isWrong = wrongPairIds?.[1] === it.id;
                  const isFlipped = isMatched || isSelected || isWrong;
                  const isStealthHint =
                    effectiveAutoHint &&
                    selectedTopId === it.id &&
                    !isMatched;

                  return (
                    <button
                      key={`pex-bot-${it.id}`}
                      type="button"
                      disabled={isMatched}
                      onClick={() => handlePairTileTap('bottom', it.id)}
                      className={`min-h-[82px] rounded-2xl p-2.5 text-center text-xs sm:text-sm font-bold text-white shadow-xs transition-all ${
                        isMatched
                          ? 'bg-emerald-600 opacity-50'
                          : isWrong
                            ? 'bg-red-600'
                            : isSelected
                              ? 'bg-[#2563c9] ring-3 ring-amber-300'
                              : isStealthHint
                                ? 'bg-[#1e3a8a] ring-2 ring-amber-300'
                                : 'bg-[#1e3a8a] hover:bg-[#2563c9]'
                      }`}
                    >
                      {isFlipped ? it.translation : '?'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TYPE D: Označ správný pár (3 dark-green Czech top + 3 blue foreign bottom) */}
          {activeEightType === 'D_pairs' && (
            <div className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.matchCorrectPair}
              </p>

              {/* Top: 3 dark green Czech buttons */}
              <div className="space-y-2">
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
                      className={`w-full min-h-[46px] rounded-2xl px-4 py-2.5 text-center text-sm font-bold text-white transition-all ${
                        isMatched
                          ? 'bg-emerald-500 opacity-40'
                          : isWrong
                            ? 'bg-red-600'
                            : isSelected
                              ? 'bg-[#15803d] ring-3 ring-amber-300'
                              : 'bg-[#166534] hover:bg-[#15803d]'
                      }`}
                    >
                      {it.translation}
                    </button>
                  );
                })}
              </div>

              <div className="h-px bg-slate-200 dark:bg-slate-700" />

              {/* Bottom: 3 blue foreign term buttons */}
              <div className="space-y-2">
                {pairBottomItems.map((it) => {
                  const isMatched = pairMatchedIds.has(it.id);
                  const isSelected = selectedBottomId === it.id;
                  const isWrong = wrongPairIds?.[1] === it.id;
                  const isStealthHint =
                    effectiveAutoHint && selectedTopId === it.id && !isMatched;

                  return (
                    <div key={`pair-bot-${it.id}`} className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isMatched}
                        onClick={() => handlePairTileTap('bottom', it.id)}
                        className={`flex-1 min-h-[46px] rounded-2xl px-4 py-2.5 text-center text-sm font-bold text-white transition-all ${
                          isMatched
                            ? 'bg-emerald-500 opacity-40'
                            : isWrong
                              ? 'bg-red-600'
                              : isSelected
                                ? 'bg-blue-500 ring-3 ring-amber-300'
                                : isStealthHint
                                  ? 'bg-[#2563c9] ring-2 ring-amber-300'
                                  : 'bg-[#2563c9] hover:bg-blue-700'
                        }`}
                      >
                        {it.term}
                      </button>
                      <button
                        type="button"
                        onClick={() => speakItemTerm(it)}
                        aria-label={`${t.practice.pronounce} ${it.term}`}
                        className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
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
            <div className="space-y-5">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.fillMissingLetters}
              </p>

              {/* Gray Czech meaning box */}
              <div className="rounded-2xl border border-slate-200 bg-slate-100 px-5 py-4 text-center dark:border-slate-700 dark:bg-slate-800">
                <p className="text-lg font-bold text-slate-900 dark:text-white">
                  {currentEntry.item.translation}
                </p>
              </div>

              {/* Blue word box with blanks */}
              <div
                className={`flex flex-wrap items-center justify-center gap-1 rounded-2xl px-5 py-4 font-mono-tabular text-2xl font-bold text-white shadow-sm ${
                  missingFeedback === 'correct'
                    ? 'bg-emerald-600'
                    : missingFeedback === 'wrong'
                      ? 'bg-red-600'
                      : 'bg-[#2563c9]'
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
                  const chosenChar = chosenId
                    ? typeEPuzzle.letterBank.find((b) => b.id === chosenId)?.char ?? '_'
                    : '_';
                  return (
                    <span
                      key={slot.index}
                      className={`inline-flex min-w-[22px] justify-center border-b-2 px-0.5 ${
                        chosenId ? 'border-amber-300 text-amber-200' : 'border-white/70 text-white/70'
                      }`}
                    >
                      {chosenChar}
                    </span>
                  );
                })}
              </div>

              {/* Dark gray square letter buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {typeEPuzzle.letterBank.map((tile) => {
                  const used = filledLetterIds.includes(tile.id);
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      disabled={used || Boolean(missingFeedback)}
                      onClick={() => handleMissingLetterTap(tile.id)}
                      className={`flex h-12 w-12 items-center justify-center rounded-xl font-mono-tabular text-lg font-bold text-white shadow-xs transition-all ${
                        used
                          ? 'bg-slate-300 text-slate-500 opacity-35'
                          : 'bg-[#374151] hover:bg-slate-700 active:scale-95'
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
                  className="flex h-12 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Delete className="h-4 w-4" />
                  <span>{t.practice.clearWord}</span>
                </button>
              </div>
            </div>
          )}

          {/* TYPE F: Co je na obrázku? */}
          {activeEightType === 'F_visual' && currentEntry && typeFCue && (
            <form onSubmit={handleTypingSubmit} className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.whatsInPicture}
              </p>

              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-700 dark:bg-slate-800/70">
                <span className="text-6xl leading-none" role="img" aria-label={currentEntry.item.translation}>
                  {typeFCue.emoji}
                </span>
                <p className="mt-3 text-sm font-bold text-slate-800 dark:text-slate-100">
                  {currentEntry.item.translation}
                </p>
                <p className="mt-1 font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {t.practice.startsWith} „{currentEntry.item.term.slice(0, 2)}…“
                </p>
                {effectiveAutoHint && (
                  <p className="mt-1 font-mono-tabular text-xs text-blue-600">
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
                className="w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3.5 text-center text-base font-bold text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-red-400 bg-red-50 text-red-800'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+1 b.)`
                    : `${t.practice.expected}: ${currentEntry.item.term}`}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-[#2563c9] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
              >
                {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
              </button>
            </form>
          )}

          {/* TYPE G: Přelož (2 Body - Psaní na klávesnici) */}
          {activeEightType === 'G_typing' && currentEntry && (
            <form onSubmit={handleTypingSubmit} className="space-y-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>{t.practice.typeCorrectTranslation}</span>
                <button
                  type="button"
                  onClick={onToggleDiacritics}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {t.practice.accents}: {diacriticsLenient ? t.practice.lenient : t.practice.strict}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-100 px-5 py-5 text-center dark:border-slate-700 dark:bg-slate-800">
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {currentEntry.item.translation}
                </p>
                {effectiveAutoHint && (
                  <p className="mt-1.5 font-mono-tabular text-xs text-blue-600">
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
                className="w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3.5 text-center text-base font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-red-400 bg-red-50 text-red-800'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+2 b.)`
                    : `${t.practice.expected}: ${currentEntry.item.term}`}
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-[#2563c9] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
              >
                {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
              </button>
            </form>
          )}

          {/* TYPE H: Vyslechni a napiš (2 Body - TTS cizojazyčný poslech) */}
          {activeEightType === 'H_listening' && currentEntry && (
            <form onSubmit={handleTypingSubmit} className="space-y-4">
              <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.practice.listenAndTypePrompt}
              </p>

              <div className="flex flex-col items-center justify-center rounded-2xl border border-cyan-200 bg-cyan-50/70 p-6 dark:border-cyan-500/30 dark:bg-cyan-950/30">
                <button
                  type="button"
                  onClick={() => speakItemTerm(currentEntry.item)}
                  aria-label={`${t.practice.pronounce} ${currentEntry.item.term}`}
                  className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-[#2563c9] text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
                >
                  <Volume2 className="h-9 w-9" />
                </button>
                <span className="mt-2.5 text-xs font-semibold text-cyan-900 dark:text-cyan-200">
                  {t.practice.playAudio} ({resolveLang(currentEntry.item)})
                </span>
                {effectiveAutoHint && (
                  <span className="mt-1 font-mono-tabular text-xs text-blue-700">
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
                className="w-full rounded-2xl border-2 border-slate-200 bg-white px-4 py-3.5 text-center text-base font-bold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />

              {translateResult && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-center text-sm font-bold ${
                    translateResult.isCorrect
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-red-400 bg-red-50 text-red-800'
                  }`}
                >
                  {translateResult.isCorrect
                    ? `${t.practice.exactMatch} (+2 b.)`
                    : `${t.practice.expected}: ${currentEntry.item.term} (${currentEntry.item.translation})`}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded-2xl bg-[#2563c9] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
                >
                  {translateResult ? t.practice.continueBtn : t.practice.checkAnswer}
                </button>

                {!translateResult && (
                  <button
                    type="button"
                    onClick={handleCantListenSkip}
                    className="w-full min-h-[44px] rounded-2xl bg-[#0891b2] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-cyan-700"
                  >
                    {t.practice.cantListenNow}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* 3. SPODNÍ OVLÁDACÍ LIŠTA: Slider [1 Bod <-> 2 Body] + "Uložit a odejít" */}
      <footer className="mx-auto mt-6 w-full max-w-2xl space-y-3">
        {/* Centered Mode Slider */}
        <div className="flex justify-center">
          <div
            role="group"
            aria-label={t.dashboard.difficultyLabel}
            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white p-1.5 shadow-sm dark:border-white/[0.1] dark:bg-[#111827]"
          >
            <button
              type="button"
              data-testid="slider-1pt"
              aria-pressed={difficulty === '1pt'}
              onClick={() => handleSwitchDifficulty('1pt')}
              className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs sm:text-sm font-bold transition-all ${
                difficulty === '1pt'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t.practice.sliderOnePt}
            </button>
            <button
              type="button"
              data-testid="slider-2pt"
              aria-pressed={difficulty === '2pt'}
              onClick={() => handleSwitchDifficulty('2pt')}
              className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs sm:text-sm font-bold transition-all ${
                difficulty === '2pt'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t.practice.sliderTwoPts}
            </button>
          </div>
        </div>

        {/* Full-width Yellow-Orange "Uložit a odejít" */}
        <button
          type="button"
          disabled={exitingSave}
          onClick={handleSaveAndExit}
          data-testid="save-and-exit-btn"
          className="flex min-h-[50px] w-full items-center justify-between rounded-2xl bg-amber-500 px-5 py-3 text-sm sm:text-base font-bold text-slate-950 shadow-md transition-transform hover:bg-amber-400 active:scale-[0.99] disabled:opacity-60"
        >
          <DoorOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t.practice.saveAndExit}</span>
          <Save className="h-5 w-5 shrink-0" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
};
