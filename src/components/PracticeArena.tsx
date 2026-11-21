import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Delete,
  Flame,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type {
  ExerciseMode,
  OwnerStealthBoosts,
  PracticeDifficulty,
  Profile,
  SessionCard,
  VocabItem,
  VocabPackage,
} from '../types';
import {
  advanceAdaptiveQueue,
  buildLetterTiles,
  buildMatchRounds,
  buildMultipleChoiceOptions,
  buildSessionQueue,
  evaluateAnswerPoints,
  evaluateTranslation,
  getBasePointsForMode,
  getStreakMilestoneBonus,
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

interface MatchTile {
  id: string;
  itemId: string;
  text: string;
  side: 'term' | 'translation';
}

interface MilestoneBannerState {
  id: number;
  streak: number;
  bonus: number;
}

export const PracticeArena: React.FC<PracticeArenaProps> = ({
  user,
  pkg,
  items,
  packageLangMap,
  isMistakeDrill = false,
  initialMode,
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

  const [activeMode, setActiveMode] = useState<ExerciseMode>(
    initialMode === 'mixed' ? 'multiple_choice' : initialMode
  );
  const [repeatDifficulty, setRepeatDifficulty] = useState<PracticeDifficulty>(
    initialMode === 'smart_translate' ? '2pt' : '1pt'
  );
  const [queue, setQueue] = useState<SessionCard[]>(() =>
    buildSessionQueue(items, initialMode === 'mixed' ? 'multiple_choice' : initialMode)
  );
  const [totalMastered, setTotalMastered] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [correctAttempts, setCorrectAttempts] = useState(0);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [sessionBonusPoints, setSessionBonusPoints] = useState(0);
  const [maxStreakInSession, setMaxStreakInSession] = useState(answerStreak);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [savingResult, setSavingResult] = useState(false);
  const [milestoneBanner, setMilestoneBanner] = useState<MilestoneBannerState | null>(null);
  const [lastPointsDelta, setLastPointsDelta] = useState<number | null>(null);

  const [isFlipped, setIsFlipped] = useState(false);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [choiceFeedback, setChoiceFeedback] = useState<'correct' | 'wrong' | null>(null);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [translateResult, setTranslateResult] = useState<TranslateCheckResult | null>(null);

  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const [builderFeedback, setBuilderFeedback] = useState<'correct' | 'wrong' | null>(null);

  const matchRounds = useMemo(() => buildMatchRounds(items, 4), [items]);
  const [matchRoundIndex, setMatchRoundIndex] = useState(0);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [matchedTotalCount, setMatchedTotalCount] = useState(0);
  const [selectedMatchTile, setSelectedMatchTile] = useState<MatchTile | null>(null);
  const [wrongMatchPair, setWrongMatchPair] = useState<[string, string] | null>(null);

  const streakRef = useRef<number>(answerStreak);
  const persistedPointsRef = useRef<number>(0);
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

  const currentCard = queue[0] ?? null;
  const isSpeedMatchMode = activeMode === 'speed_match' && items.length >= 2;
  const currentMatchRoundItems = matchRounds[matchRoundIndex] ?? [];

  const resolveLang = (item: VocabItem): string =>
    packageLangMap?.[item.packageId] ?? pkg.targetLang;

  const speakItemTerm = (item: VocabItem) => {
    const { text, lang } = resolveTtsPayload(item, resolveLang(item));
    speakWord(text, lang);
  };

  const progressPct = useMemo(() => {
    if (isSpeedMatchMode) {
      return items.length > 0
        ? Math.min(100, Math.round((matchedTotalCount / items.length) * 100))
        : 100;
    }
    if (items.length === 0) return 100;
    return Math.min(100, Math.round((totalMastered / items.length) * 100));
  }, [isSpeedMatchMode, matchedTotalCount, items.length, totalMastered]);

  const choiceOptions = useMemo(() => {
    if (!currentCard || currentCard.mode !== 'multiple_choice') return [];
    return buildMultipleChoiceOptions(
      currentCard.item,
      items,
      currentCard.attemptCount
    );
  }, [currentCard, items]);

  const letterTiles = useMemo(() => {
    if (!currentCard || currentCard.mode !== 'letter_builder') return [];
    return buildLetterTiles(
      currentCard.item.translation,
      currentCard.attemptCount + 13
    );
  }, [currentCard]);

  const matchTiles: MatchTile[] = useMemo(() => {
    const terms: MatchTile[] = currentMatchRoundItems.map((it) => ({
      id: `term-${matchRoundIndex}-${it.id}`,
      itemId: it.id,
      text: it.term,
      side: 'term',
    }));
    const translations: MatchTile[] = currentMatchRoundItems.map((it) => ({
      id: `tr-${matchRoundIndex}-${it.id}`,
      itemId: it.id,
      text: it.translation,
      side: 'translation',
    }));
    const combined = [...terms, ...translations];
    for (let i = combined.length - 1; i > 0; i--) {
      const j = (i * 7 + 3 + matchRoundIndex) % (i + 1);
      const tmp = combined[i];
      combined[i] = combined[j];
      combined[j] = tmp;
    }
    return combined;
  }, [currentMatchRoundItems, matchRoundIndex]);

  const resetCardState = () => {
    setIsFlipped(false);
    setSelectedChoice(null);
    setChoiceFeedback(null);
    setTypedAnswer('');
    setTranslateResult(null);
    setSelectedTileIds([]);
    setBuilderFeedback(null);
    setLastPointsDelta(null);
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

  const handleExitWithFlush = async () => {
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
        // Proceed to exit even if network flush fails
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
    setLastPointsDelta(wasCorrect ? scoreOutcome.totalPointsEarned : 0);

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

  const advanceQueueAfterScore = (
    wasCorrect: boolean,
    stats: {
      nextAttempts: number;
      nextCorrect: number;
      nextSessionPoints: number;
      nextMastered: number;
    }
  ) => {
    const nextQueue = advanceAdaptiveQueue(queue, wasCorrect);
    setQueue(nextQueue);
    resetCardState();

    if (nextQueue.length === 0) {
      finalizeSession(
        stats.nextSessionPoints,
        stats.nextCorrect,
        stats.nextAttempts,
        stats.nextMastered
      );
    }
  };

  const recordOutcome = (wasCorrect: boolean, basePoints: number = 1) => {
    const activeItem = currentCard?.item ?? null;
    playTone(wasCorrect ? 'correct' : 'wrong', soundEnabled);
    const stats = applyAnswerScore(activeItem, wasCorrect, basePoints);
    advanceQueueAfterScore(wasCorrect, stats);
  };

  useEffect(() => {
    if (sessionFinished || !currentCard || isSpeedMatchMode) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (currentCard.mode === 'smart_translate' && translateResult && e.key === 'Enter') {
        e.preventDefault();
        advanceQueueAfterScore(translateResult.isCorrect, {
          nextAttempts: totalAttempts,
          nextCorrect: correctAttempts,
          nextSessionPoints: sessionPoints,
          nextMastered: totalMastered,
        });
        return;
      }

      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      if (currentCard.mode === 'flashcard' && e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
        playTone('flip', soundEnabled);
      } else if (
        currentCard.mode === 'multiple_choice' &&
        !choiceFeedback &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        const idx = Number(e.key) - 1;
        const chosen = choiceOptions[idx];
        if (chosen) {
          handleMultipleChoiceSelect(chosen);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleMultipleChoiceSelect = (option: string) => {
    if (!currentCard || choiceFeedback) return;
    const isCorrect =
      option.trim().toLowerCase() ===
      currentCard.item.translation.trim().toLowerCase();
    setSelectedChoice(option);
    setChoiceFeedback(isCorrect ? 'correct' : 'wrong');
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);

    const stats = applyAnswerScore(
      currentCard.item,
      isCorrect,
      getBasePointsForMode('multiple_choice')
    );

    window.setTimeout(() => {
      advanceQueueAfterScore(isCorrect, stats);
    }, 650);
  };

  const handleTranslateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCard || translateResult) return;
    const check = evaluateTranslation(
      typedAnswer,
      currentCard.item.translation,
      diacriticsLenient
    );
    setTranslateResult(check);
    playTone(check.isCorrect ? 'correct' : 'wrong', soundEnabled);
    applyAnswerScore(
      currentCard.item,
      check.isCorrect,
      getBasePointsForMode('smart_translate')
    );
  };

  const handleLetterTileTap = (tileId: string) => {
    if (!currentCard || builderFeedback) return;
    if (selectedTileIds.includes(tileId)) {
      setSelectedTileIds((prev) => prev.filter((id) => id !== tileId));
    } else {
      const nextIds = [...selectedTileIds, tileId];
      setSelectedTileIds(nextIds);

      if (nextIds.length === letterTiles.length) {
        const constructed = nextIds
          .map((id) => letterTiles.find((tile) => tile.id === id)?.char ?? '')
          .join('');
        const isCorrect =
          constructed.trim().toLowerCase() ===
          currentCard.item.translation.trim().replace(/\s+/g, ' ').toLowerCase();
        setBuilderFeedback(isCorrect ? 'correct' : 'wrong');
        playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
        const stats = applyAnswerScore(currentCard.item, isCorrect, 1);
        window.setTimeout(() => {
          advanceQueueAfterScore(isCorrect, stats);
        }, 700);
      }
    }
  };

  const handleSpeedMatchTap = (tile: MatchTile) => {
    if (matchedIds.has(tile.itemId) || wrongMatchPair) return;

    if (!selectedMatchTile) {
      setSelectedMatchTile(tile);
      return;
    }

    if (selectedMatchTile.id === tile.id) {
      setSelectedMatchTile(null);
      return;
    }

    if (selectedMatchTile.side === tile.side) {
      setSelectedMatchTile(tile);
      return;
    }

    if (selectedMatchTile.itemId === tile.itemId) {
      const matchedItem = items.find((i) => i.id === tile.itemId) ?? null;
      playTone('correct', soundEnabled);
      const stats = applyAnswerScore(
        matchedItem,
        true,
        getBasePointsForMode('speed_match')
      );

      const nextMatched = new Set(matchedIds);
      nextMatched.add(tile.itemId);
      setMatchedIds(nextMatched);
      setMatchedTotalCount((prev) => prev + 1);
      setSelectedMatchTile(null);

      if (nextMatched.size === currentMatchRoundItems.length) {
        if (matchRoundIndex + 1 < matchRounds.length) {
          window.setTimeout(() => {
            setMatchRoundIndex((prev) => prev + 1);
            setMatchedIds(new Set());
            setSelectedMatchTile(null);
          }, 400);
        } else {
          window.setTimeout(() => {
            finalizeSession(
              stats.nextSessionPoints,
              stats.nextCorrect,
              stats.nextAttempts,
              items.length
            );
          }, 450);
        }
      }
    } else {
      const missedItem = items.find((i) => i.id === selectedMatchTile.itemId) ?? null;
      playTone('wrong', soundEnabled);
      applyAnswerScore(missedItem, false, 0);
      setWrongMatchPair([selectedMatchTile.id, tile.id]);
      window.setTimeout(() => {
        setWrongMatchPair(null);
        setSelectedMatchTile(null);
      }, 450);
    }
  };

  const handleSwitch1PtFormat = (nextFormat: 'multiple_choice' | 'speed_match') => {
    if (nextFormat === activeMode) return;
    if (nextFormat === 'speed_match' && items.length < 2) return;
    setActiveMode(nextFormat);
    setMatchRoundIndex(0);
    setMatchedIds(new Set());
    setMatchedTotalCount(0);
    setSelectedMatchTile(null);
    setWrongMatchPair(null);
    setQueue(buildSessionQueue(items, nextFormat));
    resetCardState();
  };

  const handlePracticeAgain = () => {
    const nextMode: ExerciseMode =
      repeatDifficulty === '2pt'
        ? 'smart_translate'
        : activeMode === 'speed_match' && items.length >= 2
          ? 'speed_match'
          : 'multiple_choice';

    missedInSessionRef.current = new Set();
    persistedPointsRef.current = 0;
    finalizedRef.current = false;
    setActiveMode(nextMode);
    setQueue(buildSessionQueue(items, nextMode));
    setTotalMastered(0);
    setTotalAttempts(0);
    setCorrectAttempts(0);
    setSessionPoints(0);
    setSessionBonusPoints(0);
    setMaxStreakInSession(streakRef.current);
    setMatchRoundIndex(0);
    setMatchedIds(new Set());
    setMatchedTotalCount(0);
    setSelectedMatchTile(null);
    setWrongMatchPair(null);
    setSessionFinished(false);
    resetCardState();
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

  const nextMilestone = Math.floor(answerStreak / 5) * 5 + 5;
  const remainingToMilestone = nextMilestone - answerStreak;
  const nextMilestoneBonus = getStreakMilestoneBonus(nextMilestone);
  const liveTotalPoints =
    user.lexiPoints + Math.max(0, sessionPoints - persistedPointsRef.current);

  if (sessionFinished) {
    const accuracy =
      totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 100;
    return (
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-2xl items-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.2 }}
          className="w-full rounded-xl border border-black/[0.06] bg-white p-8 text-center dark:border-white/[0.08] dark:bg-[#111827]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Check className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-slate-50">
            {t.practice.sessionComplete}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {pkg.title} · {savingResult ? t.practice.syncingProgress : t.practice.progressSaved}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {t.practice.unlimitedRepeatsHint}
          </p>

          <div className="mt-7 grid grid-cols-2 gap-4 border-y border-black/[0.06] py-6 sm:grid-cols-4 dark:border-white/[0.08]">
            <div>
              <p className="font-mono-tabular text-2xl font-bold text-indigo-600 dark:text-indigo-400">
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
              <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-slate-100">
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

          {/* Allow choosing 1pt or 2pt right before repeating */}
          <div
            className="mt-6 grid grid-cols-2 gap-2"
            role="group"
            aria-label={t.dashboard.difficultyLabel}
          >
            <button
              type="button"
              onClick={() => setRepeatDifficulty('1pt')}
              aria-pressed={repeatDifficulty === '1pt'}
              className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                repeatDifficulty === '1pt'
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600 dark:text-white'
                  : 'border-black/[0.08] bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/[0.1] dark:bg-slate-800/80 dark:text-slate-200'
              }`}
            >
              {t.dashboard.mode1Pt}
            </button>
            <button
              type="button"
              onClick={() => setRepeatDifficulty('2pt')}
              aria-pressed={repeatDifficulty === '2pt'}
              className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                repeatDifficulty === '2pt'
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-indigo-500 dark:bg-indigo-600 dark:text-white'
                  : 'border-black/[0.08] bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/[0.1] dark:bg-slate-800/80 dark:text-slate-200'
              }`}
            >
              {t.dashboard.mode2Pt}
            </button>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handlePracticeAgain}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-indigo-500 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.practice.practiceAgain}</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-black/[0.08] bg-white px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {t.practice.backToDashboard}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 md:py-10">
      {/* Exercise Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleExitWithFlush}
          aria-label={t.practice.exit}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t.practice.exit}</span>
        </button>

        {/* Progress Bar */}
        <div className="flex-1">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
            <motion.div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
              initial={false}
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            />
          </div>
        </div>

        {/* Streak Badge + Session Points + Live Total + Audio Mute */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span
            data-testid="practice-streak"
            title={t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
            className={`font-mono-tabular inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              answerStreak > 0
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
            <span>{t.practice.streakCount(answerStreak)}</span>
          </span>

          <div
            onClick={ownerEligible ? handleExercisePointsClick : undefined}
            onTouchStart={ownerEligible ? handleExerciseTouchStart : undefined}
            onTouchEnd={ownerEligible ? handleExerciseTouchEnd : undefined}
            onTouchCancel={ownerEligible ? handleExerciseTouchEnd : undefined}
            data-testid="practice-lexipoints"
            className="font-mono-tabular select-none text-right text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <span>+{sessionPoints} {t.common.pts}</span>
            <span
              data-testid="practice-total-points"
              className="hidden sm:inline ml-1.5 text-[11px] font-normal text-slate-500 dark:text-slate-400"
            >
              ({t.practice.totalScore}: {liveTotalPoints.toLocaleString()})
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? t.settings.muted : t.settings.enabled}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-black/[0.06] bg-white text-slate-600 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#111827] dark:text-slate-300"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mode Subtitle + 1-pt Format Switcher + Next Streak Milestone Hint */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {pkg.title}
            {currentCard && !isSpeedMatchMode && (
              <>
                {' '}
                · {t.practice.modeLabels[currentCard.mode]}
                {currentCard.attemptCount > 0 ? ` · ${t.practice.reviewRetry}` : ''}
              </>
            )}
            {isSpeedMatchMode && ` · ${t.practice.modeLabels.speed_match}`}
          </span>

          {(activeMode === 'multiple_choice' || activeMode === 'speed_match') && items.length >= 2 && (
            <div
              className="inline-flex items-center rounded-lg border border-black/[0.06] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#111827]"
              role="group"
              aria-label={t.dashboard.mode1Pt}
            >
              <button
                type="button"
                onClick={() => handleSwitch1PtFormat('multiple_choice')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  activeMode === 'multiple_choice'
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {t.practice.switchFormatChoice}
              </button>
              <button
                type="button"
                onClick={() => handleSwitch1PtFormat('speed_match')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  activeMode === 'speed_match'
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {t.practice.switchFormatMatch}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono-tabular">
          <span className="text-[11px] text-amber-600 dark:text-amber-400">
            {t.practice.nextMilestoneHint(remainingToMilestone, nextMilestoneBonus)}
          </span>
          {!isSpeedMatchMode ? (
            <span>{t.practice.remaining(queue.length)}</span>
          ) : (
            <span>{t.practice.matchRoundLabel(matchRoundIndex + 1, matchRounds.length)}</span>
          )}
        </div>
      </div>

      {/* Streak Milestone Visual Notification */}
      <AnimatePresence>
        {milestoneBanner && (
          <motion.div
            key={milestoneBanner.id}
            data-testid="streak-milestone-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/70 dark:text-amber-100"
          >
            <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span>{t.practice.milestoneToast(milestoneBanner.streak, milestoneBanner.bonus)}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Exercise Stage */}
      <div className="mt-4">
        {isSpeedMatchMode ? (
          <div className="rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {t.practice.speedMatchHint}
              </p>
              <span className="font-mono-tabular text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {t.practice.mode1PtBadge}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {matchTiles.map((tile) => {
                const isMatched = matchedIds.has(tile.itemId);
                const isSelected = selectedMatchTile?.id === tile.id;
                const isWrong =
                  wrongMatchPair?.[0] === tile.id || wrongMatchPair?.[1] === tile.id;
                const isStealthMatchHint =
                  effectiveAutoHint &&
                  selectedMatchTile !== null &&
                  selectedMatchTile.id !== tile.id &&
                  selectedMatchTile.side !== tile.side &&
                  selectedMatchTile.itemId === tile.itemId &&
                  !isMatched;

                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => handleSpeedMatchTap(tile)}
                    className={`min-h-[84px] rounded-xl border p-3 text-center text-sm font-medium transition-all ${
                      isMatched
                        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 opacity-35 dark:text-emerald-300'
                        : isWrong
                          ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                          : isSelected
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-100'
                            : isStealthMatchHint
                              ? 'border-indigo-400/50 bg-slate-50/50 text-slate-900 dark:border-indigo-500/40 dark:bg-slate-900/60 dark:text-slate-100'
                              : 'border-black/[0.08] bg-slate-50/50 text-slate-900 hover:border-slate-300 dark:border-white/[0.08] dark:bg-slate-900/60 dark:text-slate-100 dark:hover:border-slate-600'
                    }`}
                  >
                    {tile.text}
                  </button>
                );
              })}
            </div>
          </div>
        ) : currentCard ? (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${currentCard.item.id}-${currentCard.attemptCount}-${currentCard.mode}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
            >
              {/* MODE 1: 3D FLASHCARD FLIP */}
              {currentCard.mode === 'flashcard' && (
                <div className="space-y-5">
                  <div className="perspective-1200">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setIsFlipped((prev) => !prev);
                        playTone('flip', soundEnabled);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setIsFlipped((prev) => !prev);
                          playTone('flip', soundEnabled);
                        }
                      }}
                      aria-label={t.practice.flashcardFlipHint}
                      className="relative h-64 w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-indigo-500 rounded-xl"
                    >
                      <motion.div
                        animate={{ rotateY: isFlipped ? 180 : 0 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                        className="preserve-3d relative h-full w-full"
                      >
                        {/* Front */}
                        <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-black/[0.06] bg-white p-8 text-center dark:border-white/[0.08] dark:bg-[#111827]">
                          <span className="text-xs font-medium text-slate-400">
                            {t.practice.flashcardFlipHint}
                          </span>
                          <div className="mt-3 flex items-center justify-center gap-2.5">
                            <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 sm:text-3xl">
                              {currentCard.item.term}
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakItemTerm(currentCard.item);
                              }}
                              aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                          {effectiveAutoHint && (
                            <p className="mt-3 font-mono-tabular text-xs text-slate-400">
                              {currentCard.item.translation.slice(0, 3)}…
                            </p>
                          )}
                        </div>

                        {/* Back */}
                        <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center rounded-xl border border-indigo-500/20 bg-white p-8 text-center dark:border-indigo-400/20 dark:bg-[#111827]">
                          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                            {t.practice.translationLabel}
                          </span>
                          <div className="mt-2 flex items-center justify-center gap-2.5">
                            <p className="text-2xl font-bold text-slate-900 dark:text-slate-50 sm:text-3xl">
                              {currentCard.item.translation}
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                speakItemTerm(currentCard.item);
                              }}
                              aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                          {currentCard.item.exampleSentence && (
                            <p className="mt-3 max-w-md text-xs italic text-slate-500 dark:text-slate-400">
                              “{currentCard.item.exampleSentence}”
                            </p>
                          )}
                        </div>
                      </motion.div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => speakItemTerm(currentCard.item)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>{t.practice.pronounce}</span>
                    </button>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => recordOutcome(false, 0)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200"
                      >
                        <X className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span>{t.practice.stillLearning}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => recordOutcome(true, 1)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.practice.knowIt}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MODE 2: BLITZ MULTIPLE CHOICE */}
              {currentCard.mode === 'multiple_choice' && (
                <div className="rounded-xl border border-black/[0.06] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t.practice.selectTranslation}
                      </span>
                      <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 sm:text-3xl">
                        {currentCard.item.term}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakItemTerm(currentCard.item)}
                      aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {choiceOptions.map((option, idx) => {
                      const isThisAnswer =
                        option.trim().toLowerCase() ===
                        currentCard.item.translation.trim().toLowerCase();
                      const isPicked = selectedChoice === option;
                      const showStealthHint = effectiveAutoHint && isThisAnswer && !choiceFeedback;

                      let cardClass =
                        'border-black/[0.08] bg-slate-50/40 text-slate-900 hover:border-slate-300 dark:border-white/[0.08] dark:bg-slate-900/50 dark:text-slate-100 dark:hover:border-slate-600';

                      if (choiceFeedback) {
                        if (isThisAnswer) {
                          cardClass =
                            'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100';
                        } else if (isPicked) {
                          cardClass =
                            'border-red-500 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-100';
                        }
                      } else if (showStealthHint) {
                        cardClass =
                          'border-indigo-400/50 bg-slate-50/40 text-slate-900 dark:border-indigo-500/40 dark:bg-slate-900/50 dark:text-slate-100';
                      }

                      return (
                        <button
                          key={option}
                          type="button"
                          disabled={Boolean(choiceFeedback)}
                          onClick={() => handleMultipleChoiceSelect(option)}
                          className={`flex min-h-[56px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all active:scale-[0.99] ${cardClass}`}
                        >
                          <span>{option}</span>
                          <span className="font-mono-tabular text-xs text-slate-400">
                            {idx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* MODE 3: SMART TRANSLATE */}
              {currentCard.mode === 'smart_translate' && (
                <div className="rounded-xl border border-black/[0.06] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t.practice.typeTranslation}
                      </span>
                      <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 sm:text-3xl">
                        {currentCard.item.term}
                      </h2>
                      {effectiveAutoHint && !translateResult && (
                        <p className="mt-1.5 font-mono-tabular text-xs text-slate-400">
                          {t.practice.startsWith}:{' '}
                          {currentCard.item.translation.slice(0, Math.min(4, currentCard.item.translation.length))}…
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakItemTerm(currentCard.item)}
                        aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={onToggleDiacritics}
                        className="rounded-lg border border-black/[0.08] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {t.practice.accents}: {diacriticsLenient ? t.practice.lenient : t.practice.strict}
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleTranslateSubmit} className="mt-6 space-y-4">
                    <label htmlFor="smart-translate-input" className="sr-only">
                      {t.practice.typeTranslation}
                    </label>
                    <input
                      id="smart-translate-input"
                      type="text"
                      autoFocus
                      disabled={Boolean(translateResult)}
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder={t.practice.typePlaceholder}
                      className="w-full rounded-xl border border-black/[0.1] bg-slate-50/50 px-4 py-3.5 text-base text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
                    />

                    {translateResult ? (
                      <div className="space-y-4">
                        <div
                          className={`rounded-xl border p-4 ${
                            translateResult.isCorrect
                              ? 'border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30'
                              : 'border-red-500/30 bg-red-50/70 dark:bg-red-950/30'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {translateResult.isCorrect ? t.practice.exactMatch : t.practice.charComparison}
                              {translateResult.isCorrect && lastPointsDelta !== null && (
                                <span className="ml-2 font-mono-tabular text-emerald-700 dark:text-emerald-300">
                                  +{lastPointsDelta} {t.common.pts}
                                </span>
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() => speakItemTerm(currentCard.item)}
                              aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-700 hover:bg-white/70 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{t.practice.pronounce}</span>
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap font-mono-tabular text-sm">
                            {translateResult.diff.map((seg, i) => (
                              <span
                                key={i}
                                className={
                                  seg.status === 'match'
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : seg.status === 'missing'
                                      ? 'bg-amber-200/70 text-amber-950 underline dark:bg-amber-500/30 dark:text-amber-100'
                                      : 'text-red-500 line-through opacity-75'
                                }
                              >
                                {seg.char === ' ' ? '\u00A0' : seg.char}
                              </span>
                            ))}
                          </div>
                          {!translateResult.isCorrect && (
                            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                              {t.practice.expected}:{' '}
                              <span className="font-semibold">{currentCard.item.translation}</span>
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            advanceQueueAfterScore(translateResult.isCorrect, {
                              nextAttempts: totalAttempts,
                              nextCorrect: correctAttempts,
                              nextSessionPoints: sessionPoints,
                              nextMastered: totalMastered,
                            })
                          }
                          className="min-h-[44px] w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                        >
                          {t.practice.continueBtn}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="submit"
                        disabled={!typedAnswer.trim()}
                        className="min-h-[44px] w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        {t.practice.checkAnswer}
                      </button>
                    )}
                  </form>
                </div>
              )}

              {/* MODE 4: SYLLABLE / LETTER BUILDER */}
              {currentCard.mode === 'letter_builder' && (
                <div className="rounded-xl border border-black/[0.06] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#111827]">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {t.practice.tapTilesHint}
                      </span>
                      <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-50 sm:text-3xl">
                        {currentCard.item.term}
                      </h2>
                      {effectiveAutoHint && !builderFeedback && (
                        <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                          {t.practice.startsWith}: {currentCard.item.translation.slice(0, 3)}…
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakItemTerm(currentCard.item)}
                      aria-label={`${t.practice.pronounce} ${currentCard.item.term}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div
                    className={`mt-6 flex min-h-[56px] flex-wrap items-center gap-1.5 rounded-xl border p-3 ${
                      builderFeedback === 'correct'
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : builderFeedback === 'wrong'
                          ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                          : 'border-black/[0.08] bg-slate-50/50 dark:border-white/[0.08] dark:bg-slate-900/50'
                    }`}
                  >
                    {selectedTileIds.length === 0 ? (
                      <span className="text-xs text-slate-400">
                        {t.practice.tapTilesPlaceholder}
                      </span>
                    ) : (
                      selectedTileIds.map((id) => {
                        const tile = letterTiles.find((tileItem) => tileItem.id === id);
                        if (!tile) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => handleLetterTileTap(id)}
                            className="font-mono-tabular min-h-[36px] min-w-[32px] rounded-lg border border-black/[0.08] bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100"
                          >
                            {tile.char === ' ' ? '␣' : tile.char}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {letterTiles.map((tile) => {
                      const used = selectedTileIds.includes(tile.id);
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          disabled={used || Boolean(builderFeedback)}
                          onClick={() => handleLetterTileTap(tile.id)}
                          className={`font-mono-tabular min-h-[44px] min-w-[44px] rounded-lg border px-3 py-2 text-sm font-semibold transition-transform active:scale-95 ${
                            used
                              ? 'border-transparent bg-slate-100 text-transparent dark:bg-slate-800/40'
                              : 'border-black/[0.08] bg-white text-slate-900 hover:border-indigo-400 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {tile.char === ' ' ? '␣' : tile.char}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex justify-end">
                    <button
                      type="button"
                      disabled={selectedTileIds.length === 0 || Boolean(builderFeedback)}
                      onClick={() => setSelectedTileIds((prev) => prev.slice(0, -1))}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <Delete className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.practice.backspace}</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
};
