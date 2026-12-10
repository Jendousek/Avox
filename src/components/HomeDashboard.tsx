import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Flame,
  Gamepad2,
  GraduationCap,
  Layers,
  NotebookPen,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type {
  Classroom,
  EightModeType,
  ExerciseMode,
  LeaderboardEntry,
  PracticeDifficulty,
  Profile,
  UserMistake,
  UserProgress,
  VocabItem,
  VocabPackage,
} from '../types';
import {
  computeCheckpointStatus,
  getPackageMasteryState,
  getSessionStepTarget,
  isSafeImageUrl,
  readTodayPoints,
  resolveUnfinishedLessonResumeSteps,
} from '../utils/learningEngine';
import { isOwnerEmail } from '../utils/roles';
import {
  readAutoPlayAudioPref,
  speakWord,
  stopSpeech,
} from '../utils/sound';
import { smoothScrollToTop } from '../utils/smoothScroll';
import {
  ACCORDION_TRANSITION,
  CONTENT_SLIDE_TRANSITION,
  SlidingPill,
} from './SlidingControls';
import { HexagonMasteryRow, SingleHexagon } from './HexagonBadge';
import { Tilt3D } from './Tilt3D';
import { UserAvatarWithStatus } from './UserAvatarWithStatus';

interface HomeDashboardProps {
  user: Profile;
  classes: Classroom[];
  packages: VocabPackage[];
  vocabItems: VocabItem[];
  progress: UserProgress[];
  mistakes: UserMistake[];
  onlineUserIds: Set<string>;
  getLeaderboard: (classId: string, timeframe: 'week' | 'all') => LeaderboardEntry[];
  onStartPractice: (
    pkg: VocabPackage,
    mode: ExerciseMode,
    initialEightType?: EightModeType
  ) => void;
  onStartMultiPackagePractice: (pkgs: VocabPackage[], mode: ExerciseMode) => void;
  onStartPracticeMistakes: (mode: ExerciseMode) => void;
  onJoinClass: (code: string) => Promise<void>;
  onNavigateLeaderboard: () => void;
  onOpenLiveArena?: (pkgId?: string) => void;
  onOpenStealthModal?: () => void;
  onActiveClassChange?: (className: string | undefined) => void;
  t: Translations;
}

const NOTES_STORAGE_PREFIX = 'lexiflow_notes_';
const WOTD_DONE_PREFIX = 'lexiflow_wotd_';

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  classes,
  packages,
  vocabItems,
  progress,
  mistakes,
  onlineUserIds,
  getLeaderboard,
  onStartPractice,
  onStartMultiPackagePractice,
  onStartPracticeMistakes,
  onJoinClass,
  onNavigateLeaderboard,
  onOpenLiveArena,
  onOpenStealthModal,
  onActiveClassChange,
  t,
}) => {
  const ownerEligible = isOwnerEmail(user.email);
  const todayIso = new Date().toISOString().slice(0, 10);
  const classNavGroupId = useId();
  const pkgTabGroupId = useId();
  const limitGroupId = useId();

  const [activeClassId, setActiveClassId] = useState<string>(classes[0]?.id ?? 'all');
  const [packageTab, setPackageTab] = useState<'todo' | 'practice'>('todo');
  const [filterQuery, setFilterQuery] = useState('');
  const [displayLimit, setDisplayLimit] = useState<5 | 10 | 'all'>(5);

  // Multi-select packages mode
  const [multiSelectActive, setMultiSelectActive] = useState(false);
  const [selectedMultiIds, setSelectedMultiIds] = useState<Set<string>>(new Set());

  // Join classroom drawer
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // Interactive Dashboard Modals
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesText, setNotesText] = useState<string>(() => {
    try {
      return localStorage.getItem(`${NOTES_STORAGE_PREFIX}${user.id}`) ?? '';
    } catch {
      return '';
    }
  });
  const [notesSavedToast, setNotesSavedToast] = useState(false);

  const [wotdOpen, setWotdOpen] = useState(false);
  const [wotdDoneToday, setWotdDoneToday] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`${WOTD_DONE_PREFIX}${user.id}_${todayIso}`) === '1';
    } catch {
      return false;
    }
  });
  const [wotdRevealed, setWotdRevealed] = useState(false);

  const [quickGamesOpen, setQuickGamesOpen] = useState(false);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [storyIndex, setStoryIndex] = useState(0);
  const [chartsOpen, setChartsOpen] = useState(false);
  const [wordListPkg, setWordListPkg] = useState<VocabPackage | null>(null);

  const anyModalOpen =
    notesOpen ||
    wotdOpen ||
    quickGamesOpen ||
    storiesOpen ||
    chartsOpen ||
    Boolean(wordListPkg);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopSpeech();
        setNotesOpen(false);
        setWotdOpen(false);
        setQuickGamesOpen(false);
        setStoriesOpen(false);
        setChartsOpen(false);
        setWordListPkg(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen]);

  // Stealth Owner triple-click / long-press on LexiPoints badge
  const clickTimestampsRef = useRef<number[]>([]);
  const pressTimerRef = useRef<number | null>(null);

  const handlePointsClick = () => {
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

  const handlePointsTouchStart = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    pressTimerRef.current = window.setTimeout(() => {
      onOpenStealthModal();
    }, 2000);
  };

  const handlePointsTouchEnd = () => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const resolvedClass =
    classes.find((c) => c.id === activeClassId) ?? classes[0] ?? null;

  const selectClass = (nextId: string) => {
    setActiveClassId(nextId);
    if (onActiveClassChange) {
      if (nextId === 'all') {
        onActiveClassChange(t.dashboard.allClassrooms);
      } else {
        onActiveClassChange(classes.find((c) => c.id === nextId)?.name);
      }
    }
  };

  const classPackages = useMemo(() => {
    if (activeClassId === 'all' || !resolvedClass) return packages;
    return packages.filter((p) => p.classId === resolvedClass.id);
  }, [packages, activeClassId, resolvedClass]);

  const progressMap = useMemo(
    () =>
      new Map(
        progress
          .filter((pr) => pr.userId === user.id)
          .map((pr) => [pr.packageId, pr])
      ),
    [progress, user.id]
  );

  const itemsByPackage = useMemo(() => {
    const map = new Map<string, VocabItem[]>();
    for (const item of vocabItems) {
      const list = map.get(item.packageId) ?? [];
      list.push(item);
      map.set(item.packageId, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.position - b.position);
    }
    return map;
  }, [vocabItems]);

  const packagesWithMeta = useMemo(() => {
    return classPackages.map((pkg) => {
      const items = itemsByPackage.get(pkg.id) ?? [];
      const prog = progressMap.get(pkg.id);
      const stepTarget = getSessionStepTarget(items.length);
      const isLegacyCompleted = Boolean(
        prog &&
          prog.completedSessions >= 1 &&
          items.length > 0 &&
          prog.masteredItems >= items.length &&
          prog.masteredItems < stepTarget
      );
      const effectiveTarget = isLegacyCompleted ? items.length : stepTarget;
      const masteryState = getPackageMasteryState(
        prog?.completedSessions ?? 0,
        prog?.masteredItems ?? 0,
        prog?.bestAccuracy ?? 0,
        effectiveTarget
      );
      return {
        pkg,
        items,
        prog,
        stepTarget,
        masteryState,
      };
    });
  }, [classPackages, itemsByPackage, progressMap]);

  // Strict WocaBee two-state split:
  // State A: Uncompleted packages -> "Ke splnění" (+3 pts, locked difficulty)
  // State B: Completed packages -> "K procvičování" (unlimited repeats, unlocked 1pt / 2pt slider)
  const toCompletePackages = useMemo(
    () => packagesWithMeta.filter((entry) => entry.masteryState !== 'completed'),
    [packagesWithMeta]
  );

  const practicePackages = useMemo(
    () => packagesWithMeta.filter((entry) => entry.masteryState === 'completed'),
    [packagesWithMeta]
  );

  const visualQuickGamePkg = useMemo(() => {
    const preferredOrder = [
      ...practicePackages.map((e) => e.pkg),
      ...classPackages,
      ...packages,
    ];
    const seen = new Set<string>();
    for (const candidate of preferredOrder) {
      if (seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      const pkgItems = itemsByPackage.get(candidate.id) ?? [];
      if (pkgItems.some((it) => isSafeImageUrl(it.imageUrl))) {
        return candidate;
      }
    }
    return null;
  }, [practicePackages, classPackages, packages, itemsByPackage]);

  const activeTabList =
    packageTab === 'todo' ? toCompletePackages : practicePackages;

  const filteredPackages = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const searched = q
      ? activeTabList.filter(
          ({ pkg }) =>
            pkg.title.toLowerCase().includes(q) ||
            pkg.description.toLowerCase().includes(q)
        )
      : activeTabList;
    if (displayLimit === 'all') return searched;
    return searched.slice(0, displayLimit);
  }, [activeTabList, filterQuery, displayLimit]);

  const todayEarned = useMemo(
    () => readTodayPoints(user.id, todayIso),
    [user.id, todayIso, user.lexiPoints]
  );

  const mistakeVocabCount = useMemo(() => {
    const validIds = new Set(vocabItems.map((v) => v.id));
    return new Set(
      mistakes.filter((m) => validIds.has(m.vocabItemId)).map((m) => m.vocabItemId)
    ).size;
  }, [mistakes, vocabItems]);

  const wotdEntry = useMemo(() => {
    if (vocabItems.length === 0) return null;
    const daySeed = Number(todayIso.replace(/-/g, '')) || 1;
    const item = vocabItems[daySeed % vocabItems.length];
    const pkg = packages.find((p) => p.id === item.packageId) ?? packages[0];
    return { item, pkg };
  }, [vocabItems, packages, todayIso]);

  const storyCards = useMemo(() => {
    return vocabItems
      .filter((v) => v.exampleSentence.trim().length > 0)
      .map((item) => ({
        item,
        pkg: packages.find((p) => p.id === item.packageId) ?? packages[0],
      }));
  }, [vocabItems, packages]);

  const leaderboardEntries = useMemo(() => {
    const targetClsId = resolvedClass?.id ?? classes[0]?.id;
    if (!targetClsId) return [];
    return getLeaderboard(targetClsId, 'all');
  }, [resolvedClass, classes, getLeaderboard]);

  const myRankEntry = leaderboardEntries.find((e) => e.userId === user.id) ?? null;
  const podiumTop3 = leaderboardEntries.slice(0, 3);

  const handleSaveNotes = () => {
    try {
      localStorage.setItem(`${NOTES_STORAGE_PREFIX}${user.id}`, notesText);
      setNotesSavedToast(true);
      window.setTimeout(() => setNotesSavedToast(false), 2200);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCompleteWotd = () => {
    setWotdDoneToday(true);
    try {
      localStorage.setItem(`${WOTD_DONE_PREFIX}${user.id}_${todayIso}`, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoinSuccess(null);
    if (!joinCode.trim()) {
      setJoinError(t.dashboard.enterCodeError);
      return;
    }
    setJoining(true);
    try {
      await onJoinClass(joinCode.trim());
      setJoinSuccess(t.dashboard.joinedSuccess(joinCode.trim().toUpperCase()));
      setJoinCode('');
      setJoinOpen(false);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : t.dashboard.enterCodeError);
    } finally {
      setJoining(false);
    }
  };

  const toggleMultiId = (pkgId: string) => {
    setSelectedMultiIds((prev) => {
      const next = new Set(prev);
      if (next.has(pkgId)) {
        next.delete(pkgId);
      } else {
        next.add(pkgId);
      }
      return next;
    });
  };

  const launchDifficulty = (
    pkg: VocabPackage,
    diff: PracticeDifficulty,
    eightType?: EightModeType
  ) => {
    const mode: ExerciseMode = diff === '2pt' ? 'smart_translate' : 'multiple_choice';
    onStartPractice(pkg, mode, eightType);
  };

  const wordListItems = wordListPkg ? itemsByPackage.get(wordListPkg.id) ?? [] : [];

  const heroClassTitle =
    activeClassId === 'all'
      ? t.dashboard.allClassrooms
      : resolvedClass?.name ?? 'Trupky';

  const heroSubtitle = resolvedClass?.languagePair
    ? `${resolvedClass.languagePair} · ${t.classroomUi.unlimitedHeroSub}`
    : t.classroomUi.unlimitedHeroSub;

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#ffffff] pb-mobile-nav text-[#111815] sm:min-h-[calc(100dvh-68px)]">
      <div className="mx-auto max-w-[1440px] space-y-8 px-3.5 py-5 sm:space-y-10 sm:px-8 sm:py-8">
        {/* 1. FOREST-GREEN CLASS HERO BANNER */}
        <section
          id="overview-section"
          className="editorial-hero-gradient scroll-mt-20 rounded-[1.75rem] p-4 text-[#ffffff] sm:scroll-mt-24 sm:rounded-[2rem] sm:p-9"
        >
          {/* Class Switcher + Join Classroom */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <LayoutGroup id={classNavGroupId}>
              <div className="flex flex-wrap items-center gap-2">
                {classes.map((cls) => {
                  const selected = activeClassId === cls.id;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => selectClass(cls.id)}
                      aria-pressed={selected}
                      className={`relative min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'text-[#0e3b2c]'
                          : 'border border-white/20 bg-white/10 text-white/80 hover:bg-white/20 hover:text-[#ffffff]'
                      }`}
                    >
                      {selected && (
                        <SlidingPill
                          layoutId={`${classNavGroupId}-pill`}
                          className="rounded-full bg-[#ffffff]"
                        />
                      )}
                      <span className="relative z-10">{cls.name}</span>
                    </button>
                  );
                })}
                {classes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => selectClass('all')}
                    aria-pressed={activeClassId === 'all'}
                    className={`relative min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeClassId === 'all'
                        ? 'text-[#0e3b2c]'
                        : 'border border-white/20 bg-white/10 text-white/80 hover:bg-white/20 hover:text-[#ffffff]'
                    }`}
                  >
                    {activeClassId === 'all' && (
                      <SlidingPill
                        layoutId={`${classNavGroupId}-pill`}
                        className="rounded-full bg-[#ffffff]"
                      />
                    )}
                    <span className="relative z-10">{t.dashboard.allClassrooms}</span>
                  </button>
                )}
              </div>
            </LayoutGroup>

            <button
              type="button"
              onClick={() => setJoinOpen((prev) => !prev)}
              aria-expanded={joinOpen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 text-xs font-semibold text-[#ffffff] backdrop-blur-md transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] whitespace-nowrap sm:min-h-[40px]"
            >
              <Plus className={`h-3.5 w-3.5 transition-transform duration-200 ${joinOpen ? 'rotate-45' : ''}`} aria-hidden="true" />
              <span>{t.dashboard.joinClass}</span>
            </button>
          </div>

          {/* Join Class Code Collapsible Bar */}
          <AnimatePresence initial={false}>
            {joinOpen && (
              <motion.form
                key="join-class-drawer"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={ACCORDION_TRANSITION}
                onSubmit={handleJoinSubmit}
                className="mt-4 flex flex-col gap-3 overflow-hidden rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md sm:flex-row sm:flex-wrap sm:items-center"
              >
                <label
                  htmlFor="join-class-code"
                  className="text-xs font-semibold uppercase tracking-wider text-white/85"
                >
                  {t.classroomUi.joinClassTitle}:
                </label>
                <input
                  id="join-class-code"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder={t.dashboard.joinPlaceholder}
                  className="tabular-nums w-full rounded-full border border-white/25 bg-[#ffffff] px-4 py-2.5 text-base font-bold tracking-widest text-[#111815] placeholder:text-[#5f6b65]/60 outline-none focus:border-[#bef264] sm:w-44 md:text-xs"
                />
                <button
                  type="submit"
                  disabled={joining}
                  className="btn-pill-lime min-h-[44px] px-5 text-xs font-semibold disabled:opacity-50"
                >
                  {joining ? t.dashboard.joining : t.dashboard.joinClass}
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          {(joinError || joinSuccess) && (
            <div
              role={joinError ? 'alert' : 'status'}
              className={`mt-4 rounded-2xl px-4 py-2.5 text-xs font-semibold ${
                joinError
                  ? 'bg-[#fee2e2] text-[#dc2626]'
                  : 'bg-[#bef264] text-[#0e3b2c]'
              }`}
            >
              {joinError || joinSuccess}
            </div>
          )}

          {/* Hero Split Row */}
          <div className="mt-6 flex flex-col gap-6 sm:mt-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#bef264]">
                  {t.classroomUi.classLabelPrefix}
                </span>
                {resolvedClass?.languagePair && (
                  <span className="rounded-full bg-[#7c3aed]/70 px-3 py-1 text-[11px] font-semibold text-[#ffffff]">
                    {resolvedClass.languagePair}
                  </span>
                )}
              </div>
              <h1 className="break-words text-[clamp(2rem,8vw,3.75rem)] font-bold leading-[1.02] tracking-tight text-[#ffffff]">
                {heroClassTitle}
              </h1>
              <p className="max-w-xl text-sm text-white/75 sm:text-base">
                {heroSubtitle}
              </p>
            </div>

            {/* Right: 3 Frosted Glass Stat Cells (preserving Stealth Trigger on LexiPoints) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* LexiPoints Cell */}
              <div
                onClick={ownerEligible ? handlePointsClick : undefined}
                onTouchStart={ownerEligible ? handlePointsTouchStart : undefined}
                onTouchEnd={ownerEligible ? handlePointsTouchEnd : undefined}
                onTouchCancel={ownerEligible ? handlePointsTouchEnd : undefined}
                data-testid="dashboard-lexipoints-badge"
                className="flex min-w-0 select-none flex-col justify-between rounded-[1.25rem] border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur-md sm:min-w-[160px] sm:px-5 sm:py-4"
              >
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/75">
                  <GraduationCap className="h-3.5 w-3.5 text-[#bef264]" aria-hidden="true" />
                  <span>AvoxPoints</span>
                </div>
                <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#ffffff]">
                  {user.lexiPoints.toLocaleString('cs-CZ')}
                </p>
                <p
                  data-testid="today-points-strip"
                  className="tabular-nums mt-1 text-xs font-semibold text-[#bef264]"
                >
                  {t.classroomUi.todayEarned(todayEarned)}
                </p>
              </div>

              {/* Daily Streak Cell */}
              <div className="flex min-w-0 flex-col justify-between rounded-[1.25rem] border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur-md sm:min-w-[144px] sm:px-5 sm:py-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/75">
                  <Flame
                    className={`h-3.5 w-3.5 ${
                      user.dailyStreak > 0 ? 'text-[#bef264]' : 'text-white/50'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{t.dashboard.dailyStreak}</span>
                </div>
                <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#ffffff]">
                  {user.dailyStreak}
                </p>
                <p className="mt-1 text-xs text-white/75">
                  {t.dashboard.consecutiveDays(user.dailyStreak)}
                </p>
              </div>

              {/* Class Rank Cell */}
              <div className="flex min-w-0 flex-col justify-between rounded-[1.25rem] border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur-md sm:min-w-[144px] sm:px-5 sm:py-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white/75">
                  <Trophy className="h-3.5 w-3.5 text-[#bef264]" aria-hidden="true" />
                  <span>{t.classroomUi.yourRankShort}</span>
                </div>
                <p className="tabular-nums mt-1.5 text-2xl font-bold text-[#ffffff]">
                  {myRankEntry ? `#${myRankEntry.rank}` : '—'}
                </p>
                <p className="tabular-nums mt-1 text-xs text-white/75">
                  {myRankEntry
                    ? `${myRankEntry.classPoints.toLocaleString('cs-CZ')} ${t.common.pts}`
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. STUDIO TOOLS & PRACTICE MODULES */}
        <section aria-labelledby="practice-tiles-heading" className="space-y-4">
          <h2
            id="practice-tiles-heading"
            className="text-xs font-bold uppercase tracking-[0.14em] text-[#5f6b65]"
          >
            {t.classroomUi.practiceSectionTitle} &amp; {t.classroomUi.myOverviewTitle}
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {/* Slovíčko dne */}
            <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
              <button
                type="button"
                onClick={() => {
                  setWotdRevealed(false);
                  setWotdOpen(true);
                  if (wotdEntry && readAutoPlayAudioPref()) {
                    speakWord(
                      wotdEntry.item.term,
                      wotdEntry.pkg?.targetLang ?? 'es-ES',
                      { isAutoPlay: true }
                    );
                  }
                }}
                className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#dcfce7] text-[#15803d]">
                    <Calendar className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111815]">
                      {t.classroomUi.wordOfDay}
                    </p>
                    <p className="truncate text-xs text-[#5f6b65]">
                      {wotdEntry?.item.term ?? '—'}
                    </p>
                  </div>
                </div>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    wotdDoneToday
                      ? 'bg-[#dcfce7] text-[#15803d]'
                      : 'border border-[#e2e6e3] bg-[#f5f6f4] text-transparent'
                  }`}
                  aria-label={wotdDoneToday ? t.classroomUi.wordOfDayDone : undefined}
                >
                  {wotdDoneToday && <Check className="h-4 w-4 stroke-[2.5]" />}
                </span>
              </button>
            </Tilt3D>

            {/* QuickGames */}
            <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
              <button
                type="button"
                onClick={() => setQuickGamesOpen(true)}
                className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ede9fe] text-[#7c3aed]">
                    <Gamepad2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111815]">
                      {t.classroomUi.quickGames}
                    </p>
                    <p className="text-xs text-[#5f6b65]">
                      {t.classroomUi.gamesAvailable(visualQuickGamePkg ? 8 : 7)}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#7c3aed]" />
              </button>
            </Tilt3D>

            {/* Příběhy a kontext */}
            <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
              <button
                type="button"
                onClick={() => {
                  setStoryIndex(0);
                  setStoriesOpen(true);
                  const firstStory = storyCards[0];
                  if (firstStory && readAutoPlayAudioPref()) {
                    speakWord(
                      firstStory.item.term,
                      firstStory.pkg?.targetLang ?? 'es-ES',
                      { isAutoPlay: true }
                    );
                  }
                }}
                className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#dcfce7] text-[#15803d]">
                    <Sparkles className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111815]">
                      {t.classroomUi.aiStories}
                    </p>
                    <p className="truncate text-xs text-[#5f6b65]">
                      {t.classroomUi.aiStoriesSub}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#15803d]" />
              </button>
            </Tilt3D>

            {/* Moje poznámky */}
            <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f5f6f4] text-[#0e3b2c]">
                    <NotebookPen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111815]">
                      {t.classroomUi.myNotes}
                    </p>
                    <p className="truncate text-xs text-[#5f6b65]">
                      {notesText.trim() || t.classroomUi.notesPlaceholder}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#0e3b2c]" />
              </button>
            </Tilt3D>

            {/* Moje grafy */}
            <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
              <button
                type="button"
                onClick={() => setChartsOpen(true)}
                className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ede9fe] text-[#7c3aed]">
                    <BarChart3 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111815]">
                      {t.classroomUi.myCharts}
                    </p>
                    <p className="text-xs text-[#5f6b65]">
                      {t.classroomUi.chartsSub}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#7c3aed]" />
              </button>
            </Tilt3D>

            {/* Live Aréna */}
            {onOpenLiveArena && (
              <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
                <button
                  type="button"
                  data-testid="dashboard-live-arena-tile"
                  onClick={() => onOpenLiveArena()}
                  className="editorial-card editorial-card-border-hover group flex h-full w-full items-center justify-between p-4 text-left"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0e3b2c] text-[#bef264]">
                      <Radio className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111815]">
                        {t.liveArena.title}
                      </p>
                      <p className="truncate text-xs text-[#5f6b65]">
                        {t.liveArena.pinLabel}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#5f6b65] transition-transform group-hover:translate-x-1 group-hover:text-[#15803d]" />
                </button>
              </Tilt3D>
            )}

            {/* Chybná slovíčka (optional drill tile when mistakes exist) */}
            {mistakeVocabCount > 0 && (
              <Tilt3D maxTilt={4} liftY={-3} className="h-full" innerClassName="h-full">
                <button
                  type="button"
                  onClick={() => onStartPracticeMistakes('multiple_choice')}
                  className="group flex h-full w-full items-center justify-between rounded-[1.5rem] border border-[#dc2626]/25 bg-[#fee2e2]/45 p-4 text-left transition-colors hover:border-[#dc2626]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fee2e2] text-[#dc2626]">
                      <RotateCcw className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#111815]">
                        {t.classroomUi.mistakesQuickLabel}
                      </p>
                      <p className="tabular-nums text-xs font-semibold text-[#dc2626]">
                        {t.dashboard.cardsCount(mistakeVocabCount)}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#dc2626] transition-transform group-hover:translate-x-1" />
                </button>
              </Tilt3D>
            )}
          </div>
        </section>

        {/* 3. PACKAGE GALLERY SECTION (Strict Two-State Tabs: Ke splnění & K procvičování) */}
        <section
          id="package-list-section"
          aria-labelledby="package-list-heading"
          className="scroll-mt-20 space-y-6 sm:scroll-mt-24"
        >
          {/* Editorial Section Header + Pill Search */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#15803d]">
                {t.classroomUi.repeatBanner}
              </p>
              <h2
                id="package-list-heading"
                className="mt-1 text-3xl font-bold tracking-tight text-[#111815] sm:text-4xl"
              >
                {t.classroomUi.packageListTitle}
              </h2>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5f6b65]" />
              <label htmlFor="package-filter-input" className="sr-only">
                {t.classroomUi.filterPlaceholder}
              </label>
              <input
                id="package-filter-input"
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={t.classroomUi.filterPlaceholder}
                className="w-full rounded-full border border-[#e2e6e3] bg-[#f5f6f4] py-2.5 pl-10 pr-11 text-base text-[#111815] placeholder:text-[#5f6b65]/65 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label={t.common.close}
                  className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[#5f6b65] hover:text-[#111815]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Segmented Pill Filter Tabs */}
          <LayoutGroup id={pkgTabGroupId}>
            <div
              role="tablist"
              className="flex w-full flex-col gap-1.5 rounded-[1.5rem] bg-[#f5f6f4] p-1.5 sm:inline-flex sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:rounded-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={packageTab === 'todo'}
                data-testid="tab-todo"
                onClick={() => setPackageTab('todo')}
                className={`relative inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition-colors sm:min-h-[40px] sm:text-sm ${
                  packageTab === 'todo'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {packageTab === 'todo' && (
                  <SlidingPill
                    layoutId={`${pkgTabGroupId}-pill`}
                    activeColor="#0e3b2c"
                    className="rounded-full"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 h-2 w-2 rounded-full transition-colors ${
                    packageTab === 'todo' ? 'bg-[#bef264]' : 'bg-[#15803d]/40'
                  }`}
                />
                <span className="relative z-10">
                  {t.classroomUi.tabToCompleteFull(toCompletePackages.length)}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={packageTab === 'practice'}
                data-testid="tab-practice"
                onClick={() => setPackageTab('practice')}
                className={`relative inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-semibold transition-colors sm:min-h-[40px] sm:text-sm ${
                  packageTab === 'practice'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {packageTab === 'practice' && (
                  <SlidingPill
                    layoutId={`${pkgTabGroupId}-pill`}
                    activeColor="#4c1d95"
                    className="rounded-full"
                  />
                )}
                <Gamepad2 className="relative z-10 h-4 w-4" aria-hidden="true" />
                <span className="relative z-10">
                  {t.classroomUi.tabForPracticeFull(practicePackages.length)}
                </span>
              </button>
            </div>
          </LayoutGroup>

          {/* Package Cards Grid */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${activeClassId}-${packageTab}`}
              initial={{ opacity: 0, x: packageTab === 'todo' ? -14 : 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: packageTab === 'todo' ? 14 : -14 }}
              transition={CONTENT_SLIDE_TRANSITION}
            >
              {filteredPackages.length === 0 ? (
                <div className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#f5f6f4] p-12 text-center">
                  <BookOpen className="mx-auto h-8 w-8 text-[#5f6b65]" />
                  <p className="mt-3 text-xl font-bold text-[#111815]">
                    {packageTab === 'todo'
                      ? t.classroomUi.emptyToCompleteTitle
                      : t.classroomUi.emptyCompletedTitle}
                  </p>
                  <p className="mt-1.5 text-sm text-[#5f6b65]">
                    {t.dashboard.emptySubtitle}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredPackages.map(({ pkg, items, prog, stepTarget, masteryState }) => {
                const isCompleted = masteryState === 'completed';
                const isMultiChecked = selectedMultiIds.has(pkg.id);
                const effectiveMastered = isCompleted
                  ? stepTarget
                  : resolveUnfinishedLessonResumeSteps({
                      isUnfinishedLesson: true,
                      initialMasteredCount: prog?.masteredItems ?? 0,
                      sessionTargetSteps: stepTarget,
                      isLessonCompleted: isCompleted,
                    });
                const checkpoint = computeCheckpointStatus(effectiveMastered, stepTarget);

                return (
                  <Tilt3D
                    key={pkg.id}
                    maxTilt={4}
                    liftY={-3}
                    className="h-full"
                    innerClassName="h-full"
                  >
                    <article
                      data-testid={`package-card-${pkg.id}`}
                      className="editorial-card editorial-card-border-hover flex h-full min-w-0 flex-col justify-between p-5 sm:p-6"
                    >
                    <div>
                      {/* Top Status Pill + Hexagon Mastery Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {multiSelectActive && (
                            <input
                              type="checkbox"
                              checked={isMultiChecked}
                              onChange={() => toggleMultiId(pkg.id)}
                              aria-label={`Vybrat balík ${pkg.title}`}
                              className="h-5 w-5 rounded border-[#e2e6e3] accent-[#15803d]"
                            />
                          )}
                          <span
                            className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] ${
                              isCompleted
                                ? 'bg-[#dcfce7] text-[#0e3b2c]'
                                : 'bg-[#ede9fe] text-[#4c1d95]'
                            }`}
                          >
                            {isCompleted
                              ? t.classroomUi.completedBadge
                              : t.classroomUi.uncompletedTag}
                          </span>
                        </div>

                        <HexagonMasteryRow
                          state={masteryState}
                          progressPct={checkpoint.percent}
                        />
                      </div>

                      {/* Title + Word List Magnifier */}
                      <div className="mt-5 flex items-start justify-between gap-3">
                        <h3 className="min-w-0 break-words text-xl font-bold leading-snug tracking-tight text-[#111815] sm:text-2xl">
                          {pkg.title}
                        </h3>

                        {items.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setWordListPkg(pkg)}
                            title={t.classroomUi.wordListTitle}
                            data-testid={`pkg-wordlist-${pkg.id}`}
                            aria-label={`${t.classroomUi.wordListTitle} — ${pkg.title}`}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                          >
                            <Search className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      {/* Metadata Line */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#5f6b65]">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <Layers className="h-3.5 w-3.5" />
                          {t.dashboard.cardsCount(items.length)}
                        </span>
                        <span>·</span>
                        <span>{pkg.targetLang}</span>
                        {prog && prog.completedSessions > 0 && (
                          <>
                            <span>·</span>
                            <span className="tabular-nums font-semibold text-[#15803d]">
                              {t.dashboard.completedCount(prog.completedSessions)}
                            </span>
                          </>
                        )}
                      </div>

                      {!isCompleted && items.length > 0 && (
                        <div
                          data-testid={`pkg-progress-${pkg.id}`}
                          className="mt-4 space-y-1.5 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-3"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <span className="tabular-nums text-[#111815]">
                              {t.classroomUi.checkpointProgress(
                                effectiveMastered,
                                stepTarget,
                                checkpoint.percent
                              )}
                            </span>
                            <div className="flex items-center gap-1">
                              <span
                                data-testid={`pkg-cp25-${pkg.id}`}
                                className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  checkpoint.reached25
                                    ? 'bg-[#dcfce7] text-[#15803d]'
                                    : 'bg-[#ffffff] text-[#5f6b65]'
                                }`}
                              >
                                25%
                              </span>
                              <span
                                data-testid={`pkg-cp50-${pkg.id}`}
                                className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  checkpoint.reached50
                                    ? 'bg-[#dcfce7] text-[#15803d]'
                                    : 'bg-[#ffffff] text-[#5f6b65]'
                                }`}
                              >
                                50%
                              </span>
                            </div>
                          </div>
                          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#ffffff]">
                            <motion.div
                              className="h-full rounded-full bg-gradient-to-r from-[#15803d] to-[#7c3aed]"
                              initial={false}
                              animate={{ width: `${checkpoint.percent}%` }}
                              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                            />
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-1/4 top-0 w-0.5 bg-[#e2e6e3]"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-1/2 top-0 w-0.5 bg-[#e2e6e3]"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Bottom CTA Bar */}
                    <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#e2e6e3] pt-4">
                      {!isCompleted ? (
                        <>
                          <span className="text-xs font-semibold text-[#5f6b65]">
                            {t.practice.firstCompletionBadge}
                          </span>
                          <button
                            type="button"
                            disabled={items.length === 0}
                            data-testid={`launch-todo-${pkg.id}`}
                            onClick={() => onStartPractice(pkg, 'first_completion')}
                            className="btn-pill-forest inline-flex min-h-[44px] items-center justify-center gap-2 px-5 text-xs font-semibold whitespace-nowrap disabled:opacity-40"
                          >
                            <span>{t.classroomUi.launchLessonBtn}</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="tabular-nums text-xs font-semibold text-[#5f6b65]">
                            1 / 2 {t.common.pts}
                          </span>
                          <button
                            type="button"
                            disabled={items.length === 0}
                            data-testid={`launch-practice-${pkg.id}`}
                            onClick={() => launchDifficulty(pkg, '1pt')}
                            className="btn-pill-violet inline-flex min-h-[44px] items-center justify-center gap-2 px-5 text-xs whitespace-nowrap disabled:opacity-40"
                          >
                            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.classroomUi.practiceBtn}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                  </Tilt3D>
                );
              })}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Legend + Display Limit + Multi-Package Action */}
          <div className="flex flex-col gap-4 border-t border-[#e2e6e3] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#5f6b65]">
              <span className="inline-flex items-center gap-1.5">
                <SingleHexagon tone="gray" size="sm" />
                <span>{t.classroomUi.legendUnstarted}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <SingleHexagon tone="amber" checked size="sm" />
                <span>{t.classroomUi.legendCurrent}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <SingleHexagon tone="green" checked size="sm" />
                <span>{t.classroomUi.legendCompleted}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5f6b65]">
              <span className="font-medium">{t.classroomUi.showLabel}</span>
              <LayoutGroup id={limitGroupId}>
                <div
                  role="group"
                  aria-label={t.classroomUi.showLabel}
                  className="inline-flex items-center gap-1 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] p-0.5"
                >
                  {([5, 10, 'all'] as const).map((lim) => {
                    const selected = displayLimit === lim;
                    return (
                      <button
                        key={String(lim)}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setDisplayLimit(lim)}
                        className={`relative tabular-nums inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full px-3 py-1 text-xs font-semibold transition-colors sm:min-h-[34px] sm:min-w-[34px] ${
                          selected
                            ? 'text-[#ffffff]'
                            : 'text-[#5f6b65] hover:text-[#111815]'
                        }`}
                      >
                        {selected && <SlidingPill layoutId={`${limitGroupId}-pill`} />}
                        <span className="relative z-10">
                          {lim === 'all' ? t.classroomUi.showAll : lim}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </div>
          </div>

          <div className="pt-1">
            <AnimatePresence mode="wait" initial={false}>
              {!multiSelectActive ? (
                <motion.div
                  key="multi-off"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={CONTENT_SLIDE_TRANSITION}
                >
                  <button
                    type="button"
                    disabled={classPackages.length === 0}
                    onClick={() => {
                      setMultiSelectActive(true);
                      setSelectedMultiIds(new Set(classPackages.slice(0, 2).map((p) => p.id)));
                    }}
                    className="btn-pill-outline flex h-12 w-full items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-40"
                  >
                    <Layers className="h-4 w-4 text-[#15803d]" />
                    <span>{t.classroomUi.practiceMultipleBtn}</span>
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="multi-on"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={CONTENT_SLIDE_TRANSITION}
                  className="flex flex-col gap-2.5 sm:flex-row"
                >
                  <button
                    type="button"
                    disabled={selectedMultiIds.size === 0}
                    onClick={() => {
                      const chosen = classPackages.filter((p) => selectedMultiIds.has(p.id));
                      if (chosen.length > 0) {
                        setMultiSelectActive(false);
                        onStartMultiPackagePractice(chosen, 'multiple_choice');
                      }
                    }}
                    className="btn-pill-forest flex h-12 flex-1 items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] disabled:opacity-40"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    <span>{t.classroomUi.practiceSelectedBtn(selectedMultiIds.size)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMultiSelectActive(false)}
                    className="btn-pill-outline h-12 px-6 text-xs font-semibold"
                  >
                    {t.classroomUi.cancelMultiSelect}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* 4. CLASS LEADERBOARD PODIUM & ROSTER */}
        <section
          aria-labelledby="podium-heading"
          className="space-y-6 rounded-[1.75rem] border border-[#e2e6e3] bg-[#f5f6f4] p-4 sm:space-y-7 sm:rounded-[2rem] sm:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e2e6e3] pb-5 sm:pb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7c3aed]">
                {resolvedClass?.name ?? t.nav.leaderboard}
              </p>
              <h2
                id="podium-heading"
                className="mt-1 text-2xl font-bold tracking-tight text-[#111815] sm:text-4xl"
              >
                {t.classroomUi.classLeaderboardTitle}
              </h2>
              {myRankEntry && (
                <p className="mt-1.5 text-xs font-medium text-[#5f6b65]">
                  {t.classroomUi.yourPlace(myRankEntry.rank, leaderboardEntries.length)}
                </p>
              )}
            </div>

            {myRankEntry && (
              <div className="tabular-nums rounded-full bg-[#dcfce7] px-4 py-2 text-xs font-bold text-[#0e3b2c]">
                {myRankEntry.classPoints.toLocaleString('cs-CZ')} {t.common.pts}
              </div>
            )}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={resolvedClass?.id ?? 'no-class-podium'}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={CONTENT_SLIDE_TRANSITION}
              className="space-y-6 sm:space-y-7"
            >
              {/* 3-Column Podium */}
              {podiumTop3.length > 0 && (
                <div className="grid grid-cols-3 items-end gap-2 pt-3 sm:gap-5 sm:pt-4">
                  {/* 2nd Place */}
                  {(() => {
                    const second = podiumTop3[1];
                    return (
                      <div className="flex flex-col items-center text-center">
                        {second ? (
                          <>
                            <UserAvatarWithStatus
                              name={second.displayName}
                              isOnline={onlineUserIds.has(second.userId)}
                              onlineLabel={t.common.online}
                              offlineLabel={t.common.offline}
                              highlight={second.userId === user.id}
                            />
                            <p className="mt-2 max-w-full truncate text-xs font-bold text-[#111815] sm:text-sm">
                              {second.displayName}
                            </p>
                            <p className="tabular-nums text-[11px] font-semibold text-[#5f6b65]">
                              {second.classPoints.toLocaleString('cs-CZ')}
                            </p>
                            <div className="mt-3 flex h-24 w-full flex-col items-center justify-center rounded-t-2xl border border-b-0 border-[#7c3aed]/35 bg-[#ffffff]">
                              <span className="text-2xl font-bold text-[#7c3aed]">2</span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f6b65]">
                                #02
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="h-24 w-full rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]/60" />
                        )}
                      </div>
                    );
                  })()}

                  {/* 1st Place (Forest Green #0e3b2c + Lime #bef264) */}
                  {(() => {
                    const first = podiumTop3[0];
                    return (
                      <div className="flex flex-col items-center text-center">
                        {first && (
                          <>
                            <UserAvatarWithStatus
                              name={first.displayName}
                              isOnline={onlineUserIds.has(first.userId)}
                              onlineLabel={t.common.online}
                              offlineLabel={t.common.offline}
                              highlight={first.userId === user.id}
                            />
                            <p className="mt-2 max-w-full truncate text-xs font-bold text-[#0e3b2c] sm:text-sm">
                              {first.displayName}
                            </p>
                            <p className="tabular-nums text-xs font-bold text-[#15803d]">
                              {first.classPoints.toLocaleString('cs-CZ')}
                            </p>
                            <div className="mt-3 flex h-32 w-full flex-col items-center justify-center rounded-t-2xl bg-[#0e3b2c] text-[#ffffff]">
                              <span className="text-3xl font-bold text-[#bef264]">1</span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                                #01
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}

                  {/* 3rd Place */}
                  {(() => {
                    const third = podiumTop3[2];
                    return (
                      <div className="flex flex-col items-center text-center">
                        {third ? (
                          <>
                            <UserAvatarWithStatus
                              name={third.displayName}
                              isOnline={onlineUserIds.has(third.userId)}
                              onlineLabel={t.common.online}
                              offlineLabel={t.common.offline}
                              highlight={third.userId === user.id}
                            />
                            <p className="mt-2 max-w-full truncate text-xs font-bold text-[#111815] sm:text-sm">
                              {third.displayName}
                            </p>
                            <p className="tabular-nums text-[11px] font-semibold text-[#5f6b65]">
                              {third.classPoints.toLocaleString('cs-CZ')}
                            </p>
                            <div className="mt-3 flex h-20 w-full flex-col items-center justify-center rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]">
                              <span className="text-xl font-bold text-[#5f6b65]">3</span>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f6b65]">
                                #03
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="h-20 w-full rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]/60" />
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Hairline Class Members Preview */}
              {leaderboardEntries.length > 0 && (
                <ul className="divide-y divide-[#e2e6e3] overflow-hidden rounded-2xl border border-[#e2e6e3] bg-[#ffffff]">
                  {leaderboardEntries.slice(0, 5).map((entry) => {
                    const isSelf = entry.userId === user.id;
                    return (
                      <li
                        key={entry.userId}
                        className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${
                          isSelf ? 'bg-[#dcfce7]/40' : ''
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="tabular-nums w-7 text-xs font-bold text-[#5f6b65]">
                            #{entry.rank}
                          </span>
                          <UserAvatarWithStatus
                            name={entry.displayName}
                            isOnline={onlineUserIds.has(entry.userId)}
                            onlineLabel={t.common.online}
                            offlineLabel={t.common.offline}
                            highlight={isSelf}
                          />
                          <span className="truncate font-semibold text-[#111815]">
                            {entry.displayName}
                            {isSelf && (
                              <span className="ml-1.5 text-xs font-semibold text-[#15803d]">
                                ({t.common.you})
                              </span>
                            )}
                          </span>
                        </div>
                        <span className="tabular-nums text-xs font-bold text-[#0e3b2c]">
                          {entry.classPoints.toLocaleString('cs-CZ')} {t.common.pts}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => smoothScrollToTop()}
              className="btn-pill-outline order-2 min-h-[44px] px-5 text-xs font-semibold sm:order-1"
            >
              {t.classroomUi.backBtn}
            </button>
            <button
              type="button"
              onClick={onNavigateLeaderboard}
              className="btn-pill-forest order-1 min-h-[44px] px-6 text-xs font-semibold sm:order-2"
            >
              {t.classroomUi.viewFullLeaderboard}
            </button>
          </div>
        </section>
      </div>

      {/* MODAL 1: Moje poznámky */}
      <AnimatePresence>
        {notesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.myNotes}
            onClick={(e) => {
              if (e.target === e.currentTarget) setNotesOpen(false);
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <h3 className="text-xl font-bold text-[#111815]">
                  {t.classroomUi.myNotes}
                </h3>
                <button
                  type="button"
                  onClick={() => setNotesOpen(false)}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={6}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                placeholder={t.classroomUi.notesPlaceholder}
                className="mt-4 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-4 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              />
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#15803d]">
                  {notesSavedToast ? t.classroomUi.notesSaved : ''}
                </span>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="btn-pill-forest min-h-[44px] px-6 text-xs font-semibold"
                >
                  {t.common.save}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Slovíčko dne */}
      <AnimatePresence>
        {wotdOpen && wotdEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.wordOfDay}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                stopSpeech();
                setWotdOpen(false);
              }
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#0e3b2c]">
                  <Calendar className="h-3.5 w-3.5 text-[#15803d]" />
                  <span>{t.classroomUi.wordOfDay}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setWotdOpen(false);
                  }}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="perspective-900 mt-5">
                <motion.div
                  initial={false}
                  animate={{ rotateY: wotdRevealed ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 24, mass: 0.75 }}
                  className="preserve-3d relative grid w-full"
                >
                  <div
                    aria-hidden={wotdRevealed}
                    className="flip-face-front col-start-1 row-start-1 flex flex-col items-center justify-center rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-5 text-center sm:p-6"
                  >
                    <p className="break-words text-2xl font-bold text-[#111815] sm:text-3xl">
                      {wotdEntry.item.term}
                    </p>
                    <button
                      type="button"
                      tabIndex={wotdRevealed ? -1 : undefined}
                      onClick={() =>
                        speakWord(wotdEntry.item.term, wotdEntry.pkg?.targetLang ?? 'es-ES')
                      }
                      className="btn-pill-outline mt-4 inline-flex min-h-[44px] items-center gap-2 px-5 text-xs font-semibold"
                    >
                      <Volume2 className="h-4 w-4 text-[#15803d]" />
                      <span>{t.practice.pronounce}</span>
                    </button>
                  </div>

                  <div
                    aria-hidden={!wotdRevealed}
                    className="flip-face-back col-start-1 row-start-1 flex flex-col items-center justify-center rounded-2xl border border-[#15803d]/35 bg-[#f5f6f4] p-5 text-center sm:p-6"
                  >
                    <p className="break-words text-xl font-bold text-[#111815] sm:text-2xl">
                      {wotdEntry.item.term}
                    </p>
                    <div className="mt-3 w-full border-t border-[#e2e6e3] pt-3">
                      <p className="break-words text-lg font-bold text-[#15803d]">
                        {wotdEntry.item.translation}
                      </p>
                      {wotdEntry.item.exampleSentence && (
                        <p className="mt-1.5 text-xs italic text-[#5f6b65]">
                          „{wotdEntry.item.exampleSentence}“
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      tabIndex={!wotdRevealed ? -1 : undefined}
                      onClick={() =>
                        speakWord(wotdEntry.item.term, wotdEntry.pkg?.targetLang ?? 'es-ES')
                      }
                      className="btn-pill-outline mt-4 inline-flex min-h-[44px] items-center gap-2 px-5 text-xs font-semibold"
                    >
                      <Volume2 className="h-4 w-4 text-[#15803d]" />
                      <span>{t.practice.pronounce}</span>
                    </button>
                  </div>
                </motion.div>
              </div>

              <div className="mt-5">
                {!wotdRevealed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWotdRevealed(true);
                      handleCompleteWotd();
                    }}
                    className="btn-pill-forest min-h-[44px] w-full text-xs font-semibold"
                  >
                    Zobrazit překlad a splnit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWotdOpen(false)}
                    className="btn-pill-lime min-h-[44px] w-full text-xs font-bold"
                  >
                    {t.common.done} ✓
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: QuickGames launcher (All 8 modes) */}
      <AnimatePresence>
        {quickGamesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.quickGames}
            onClick={(e) => {
              if (e.target === e.currentTarget) setQuickGamesOpen(false);
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <h3 className="text-xl font-bold text-[#111815]">
                  {t.classroomUi.quickGames}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickGamesOpen(false)}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    { type: 'A_choice', diff: '1pt', label: t.practice.modeTypeLabels.A_choice },
                    { type: 'B_spelling', diff: '1pt', label: t.practice.modeTypeLabels.B_spelling },
                    { type: 'C_pexeso', diff: '1pt', label: t.practice.modeTypeLabels.C_pexeso },
                    { type: 'D_pairs', diff: '1pt', label: t.practice.modeTypeLabels.D_pairs },
                    { type: 'E_missing_letters', diff: '1pt', label: t.practice.modeTypeLabels.E_missing_letters },
                    { type: 'F_visual', diff: '2pt', label: t.practice.modeTypeLabels.F_visual },
                    { type: 'G_typing', diff: '2pt', label: t.practice.modeTypeLabels.G_typing },
                    { type: 'H_listening', diff: '2pt', label: t.practice.modeTypeLabels.H_listening },
                  ] as Array<{ type: EightModeType; diff: PracticeDifficulty; label: string }>
                ).map((game) => {
                  const defaultPkg =
                    practicePackages[0]?.pkg ?? classPackages[0] ?? packages[0] ?? null;
                  const targetPkg =
                    game.type === 'F_visual' ? visualQuickGamePkg : defaultPkg;
                  const missingImages = game.type === 'F_visual' && !targetPkg;
                  return (
                    <button
                      key={game.type}
                      type="button"
                      disabled={!targetPkg}
                      data-testid={`quickgame-${game.type}`}
                      onClick={() => {
                        if (targetPkg) {
                          setQuickGamesOpen(false);
                          launchDifficulty(targetPkg, game.diff, game.type);
                        }
                      }}
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-xs font-semibold transition-colors ${
                        !targetPkg
                          ? 'cursor-not-allowed border-[#e2e6e3] bg-[#f5f6f4]/60 text-[#5f6b65]/60'
                          : 'border-[#e2e6e3] bg-[#f5f6f4] text-[#111815] hover:border-[#7c3aed] hover:bg-[#ede9fe]'
                      }`}
                    >
                      <span className="min-w-0">{game.label}</span>
                      <span
                        className={`tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          missingImages
                            ? 'bg-[#e2e6e3]/70 text-[#5f6b65]'
                            : game.diff === '2pt'
                              ? 'bg-[#ede9fe] text-[#4c1d95]'
                              : 'bg-[#dcfce7] text-[#0e3b2c]'
                        }`}
                      >
                        {missingImages
                          ? t.classroomUi.quickGameRequiresImages
                          : game.diff === '2pt'
                            ? '+2 b.'
                            : '+1 b.'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 4: Příběhy a kontext */}
      <AnimatePresence>
        {storiesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.storyModalTitle}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                stopSpeech();
                setStoriesOpen(false);
              }
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <h3 className="text-xl font-bold text-[#111815]">
                  {t.classroomUi.storyModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setStoriesOpen(false);
                  }}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {storyCards.length > 0 ? (
                (() => {
                  const card = storyCards[storyIndex % storyCards.length];
                  return (
                    <div className="mt-5 space-y-4">
                      <div className="perspective-900">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.div
                            key={storyIndex}
                            initial={{ opacity: 0, rotateY: -18, scale: 0.97 }}
                            animate={{ opacity: 1, rotateY: 0, scale: 1 }}
                            exit={{ opacity: 0, rotateY: 18, scale: 0.97 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                            className="rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-4 sm:p-5"
                          >
                            <p className="text-xs font-bold uppercase tracking-wider text-[#7c3aed]">
                              {card.item.term} · {card.item.translation}
                            </p>
                            <p className="mt-3 text-lg font-semibold leading-snug text-[#111815] sm:text-xl">
                              „{card.item.exampleSentence}“
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                speakWord(
                                  card.item.term,
                                  card.pkg?.targetLang ?? 'es-ES'
                                )
                              }
                              className="btn-pill-outline mt-4 inline-flex min-h-[44px] items-center gap-2 px-4 text-xs font-semibold"
                            >
                              <Volume2 className="h-3.5 w-3.5 text-[#15803d]" />
                              <span>
                                {t.practice.pronounce} ({card.item.term})
                              </span>
                            </button>
                          </motion.div>
                        </AnimatePresence>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx = (storyIndex + 1) % storyCards.length;
                          setStoryIndex(nextIdx);
                          const nextCard = storyCards[nextIdx];
                          if (nextCard && readAutoPlayAudioPref()) {
                            speakWord(
                              nextCard.item.term,
                              nextCard.pkg?.targetLang ?? 'es-ES',
                              { isAutoPlay: true }
                            );
                          }
                        }}
                        className="btn-pill-forest min-h-[44px] w-full text-xs font-semibold"
                      >
                        {t.classroomUi.nextStoryCard} ({(storyIndex % storyCards.length) + 1}/{storyCards.length})
                      </button>
                    </div>
                  );
                })()
              ) : (
                <p className="mt-4 text-sm text-[#5f6b65]">{t.dashboard.emptyTitle}</p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 5: Moje grafy */}
      <AnimatePresence>
        {chartsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.chartsModalTitle}
            onClick={(e) => {
              if (e.target === e.currentTarget) setChartsOpen(false);
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <h3 className="text-xl font-bold text-[#111815]">
                  {t.classroomUi.chartsModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setChartsOpen(false)}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-5 grid grid-cols-3 divide-x divide-[#e2e6e3] rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] text-center">
                <div className="min-w-0 p-2.5 sm:p-3.5">
                  <p className="tabular-nums text-lg font-bold text-[#0e3b2c] sm:text-xl">
                    {progress.reduce((acc, p) => acc + p.masteredItems, 0)}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-[#5f6b65] sm:text-[11px]">
                    {t.classroomUi.totalMasteredLabel}
                  </p>
                </div>
                <div className="min-w-0 p-2.5 sm:p-3.5">
                  <p className="tabular-nums text-lg font-bold text-[#15803d] sm:text-xl">
                    {progress.length > 0
                      ? Math.max(...progress.map((p) => p.bestAccuracy))
                      : 0}
                    %
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-[#5f6b65] sm:text-[11px]">
                    {t.classroomUi.bestAccuracyLabel}
                  </p>
                </div>
                <div className="min-w-0 p-2.5 sm:p-3.5">
                  <p className="tabular-nums text-lg font-bold text-[#7c3aed] sm:text-xl">
                    {progress.reduce((acc, p) => acc + p.completedSessions, 0)}
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-[#5f6b65] sm:text-[11px]">
                    {t.classroomUi.sessionsCompletedLabel}
                  </p>
                </div>
              </div>

              <div className="mt-5 max-h-60 space-y-3 overflow-y-auto pr-1">
                {packagesWithMeta.map(({ pkg, prog, stepTarget, masteryState }) => {
                  const cp = computeCheckpointStatus(
                    masteryState === 'completed' ? stepTarget : prog?.masteredItems ?? 0,
                    stepTarget
                  );
                  const pct = masteryState === 'completed' ? 100 : cp.percent;
                  return (
                    <div key={pkg.id} className="space-y-1.5">
                      <div className="flex justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#111815]">
                          {pkg.title}
                        </span>
                        <span className="tabular-nums shrink-0 font-semibold text-[#5f6b65]">
                          {pct}% ({prog?.bestAccuracy ?? 0}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#f5f6f4]">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-[#15803d] to-[#7c3aed]"
                          initial={false}
                          animate={{ width: `${pct}%` }}
                          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 6: Přehled slovíček v balíku */}
      <AnimatePresence>
        {wordListPkg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${t.classroomUi.wordListTitle} — ${wordListPkg.title}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setWordListPkg(null);
            }}
            className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="editorial-popup-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-[#111815] sm:p-7"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#e2e6e3] pb-4">
                <div className="min-w-0">
                  <h3 className="break-words text-xl font-bold text-[#111815]">
                    {wordListPkg.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-medium text-[#5f6b65]">
                    {t.classroomUi.wordListTitle} · {wordListPkg.targetLang}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWordListPkg(null)}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ul className="mt-5 max-h-[55dvh] divide-y divide-[#e2e6e3] overflow-y-auto rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4]">
                {wordListItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="break-words font-semibold text-[#111815]">{item.term}</p>
                      <p className="break-words text-xs text-[#5f6b65]">{item.translation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(item.term, wordListPkg.targetLang)}
                      aria-label={`${t.practice.pronounce} ${item.term}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dcfce7] text-[#0e3b2c] transition-colors hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
