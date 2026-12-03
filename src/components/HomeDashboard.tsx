import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Flame,
  Gamepad2,
  GraduationCap,
  Home,
  Layers,
  NotebookPen,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
  getPackageMasteryState,
  readTodayPoints,
} from '../utils/learningEngine';
import { isOwnerEmail } from '../utils/roles';
import { speakWord } from '../utils/sound';
import { HexagonMasteryRow, SingleHexagon } from './HexagonBadge';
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
  onOpenStealthModal?: () => void;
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
  onOpenStealthModal,
  t,
}) => {
  const ownerEligible = isOwnerEmail(user.email);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [activeClassId, setActiveClassId] = useState<string>(classes[0]?.id ?? 'all');
  const [packageTab, setPackageTab] = useState<'todo' | 'practice'>('todo');
  const [filterQuery, setFilterQuery] = useState('');
  const [displayLimit, setDisplayLimit] = useState<5 | 10 | 'all'>(5);
  const [cardDifficulties, setCardDifficulties] = useState<Record<string, PracticeDifficulty>>({});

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
      const masteryState = getPackageMasteryState(
        prog?.completedSessions ?? 0,
        prog?.masteredItems ?? 0,
        prog?.bestAccuracy ?? 0,
        items.length
      );
      return {
        pkg,
        items,
        prog,
        masteryState,
      };
    });
  }, [classPackages, itemsByPackage, progressMap]);

  const toCompletePackages = useMemo(
    () => packagesWithMeta.filter((entry) => entry.masteryState !== 'completed'),
    [packagesWithMeta]
  );

  const practicePackages = useMemo(() => {
    // "K procvičování" includes all packages (especially completed ones, available infinitely)
    const completed = packagesWithMeta.filter((e) => e.masteryState === 'completed');
    return completed.length > 0 ? completed : packagesWithMeta;
  }, [packagesWithMeta]);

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

  // Daily word of the day (deterministic by day + user)
  const wotdEntry = useMemo(() => {
    if (vocabItems.length === 0) return null;
    const daySeed = Number(todayIso.replace(/-/g, '')) || 1;
    const item = vocabItems[daySeed % vocabItems.length];
    const pkg = packages.find((p) => p.id === item.packageId) ?? packages[0];
    return { item, pkg };
  }, [vocabItems, packages, todayIso]);

  // Story / Context sentence cards
  const storyCards = useMemo(() => {
    return vocabItems
      .filter((v) => v.exampleSentence.trim().length > 0)
      .map((item) => ({
        item,
        pkg: packages.find((p) => p.id === item.packageId) ?? packages[0],
      }));
  }, [vocabItems, packages]);

  // Class Podium Leaderboard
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

  const launchDifficulty = (pkg: VocabPackage, diff: PracticeDifficulty, eightType?: EightModeType) => {
    const mode: ExerciseMode = diff === '2pt' ? 'smart_translate' : 'multiple_choice';
    onStartPractice(pkg, mode, eightType);
  };

  const wordListItems = wordListPkg ? itemsByPackage.get(wordListPkg.id) ?? [] : [];

  return (
    <div className="bg-honeycomb min-h-[calc(100vh-4rem)] pb-24 md:pb-14">
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {/* 1. HORNÍ HLAVIČKA TŘÍDY */}
        <header className="space-y-4">
          {/* Top Breadcrumb + Class Switcher + Join Class */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Drobečková navigace" className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setActiveClassId(classes[0]?.id ?? 'all')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-black/[0.08] text-slate-700 shadow-2xs hover:bg-slate-50 dark:bg-[#111827] dark:border-white/[0.1] dark:text-slate-200"
                aria-label="Domů"
              >
                <Home className="h-4 w-4" />
              </button>
              <span className="text-slate-400">/</span>
              {classes.length <= 1 ? (
                <span className="font-bold text-slate-900 dark:text-slate-50">
                  {resolvedClass?.name ?? 'Trupky'}
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {classes.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => setActiveClassId(cls.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        activeClassId === cls.id
                          ? 'bg-slate-900 text-white dark:bg-indigo-600'
                          : 'bg-white border border-black/[0.08] text-slate-700 hover:bg-slate-50 dark:bg-[#111827] dark:border-white/[0.1] dark:text-slate-300'
                      }`}
                    >
                      {cls.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActiveClassId('all')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activeClassId === 'all'
                        ? 'bg-slate-900 text-white dark:bg-indigo-600'
                        : 'bg-white border border-black/[0.08] text-slate-600 hover:bg-slate-50 dark:bg-[#111827] dark:border-white/[0.1] dark:text-slate-300'
                    }`}
                  >
                    {t.dashboard.allClassrooms}
                  </button>
                </div>
              )}
            </nav>

            <button
              type="button"
              onClick={() => setJoinOpen((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-200"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.dashboard.joinClass}</span>
            </button>
          </div>

          {/* Join Class Code Collapsible Bar */}
          {joinOpen && (
            <form
              onSubmit={handleJoinSubmit}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-black/[0.08] bg-white p-3 shadow-sm dark:border-white/[0.1] dark:bg-[#111827]"
            >
              <label htmlFor="join-class-code" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t.classroomUi.joinClassTitle}:
              </label>
              <input
                id="join-class-code"
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t.dashboard.joinPlaceholder}
                className="font-mono-tabular w-40 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold tracking-wider text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={joining}
                className="rounded-lg bg-[#2563c9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {joining ? t.dashboard.joining : t.dashboard.joinClass}
              </button>
            </form>
          )}

          {(joinError || joinSuccess) && (
            <div
              role={joinError ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                joinError
                  ? 'border-red-500/20 bg-red-50 text-red-700'
                  : 'border-emerald-500/20 bg-emerald-50 text-emerald-700'
              }`}
            >
              {joinError || joinSuccess}
            </div>
          )}

          {/* Centered Dark-Brown Graduation Cap Badge + LexiPoints & Moje poznámky */}
          <div className="flex flex-col items-center gap-3 pt-1 text-center">
            <div
              onClick={ownerEligible ? handlePointsClick : undefined}
              onTouchStart={ownerEligible ? handlePointsTouchStart : undefined}
              onTouchEnd={ownerEligible ? handlePointsTouchEnd : undefined}
              onTouchCancel={ownerEligible ? handlePointsTouchEnd : undefined}
              data-testid="dashboard-lexipoints-badge"
              className="inline-flex select-none items-center gap-3 rounded-2xl bg-[#533522] px-6 py-3 text-white shadow-md ring-1 ring-black/10"
            >
              <GraduationCap className="h-6 w-6 text-amber-200 shrink-0" aria-hidden="true" />
              <span className="font-mono-tabular text-xl sm:text-2xl font-bold tracking-tight">
                {user.lexiPoints.toLocaleString('cs-CZ')} LexiPoints
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.classroomUi.myNotes}</span>
              </button>

              {mistakeVocabCount > 0 && (
                <button
                  type="button"
                  onClick={() => onStartPracticeMistakes('multiple_choice')}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-1.5 text-xs font-semibold text-rose-800 shadow-2xs transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t.classroomUi.mistakesQuickLabel} ({mistakeVocabCount})
                  </span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* 2. SEKCE PROCVIČOVÁNÍ */}
        <section aria-labelledby="practice-tiles-heading" className="space-y-3">
          <h2
            id="practice-tiles-heading"
            className="text-xs font-bold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400"
          >
            {t.classroomUi.practiceSectionTitle}
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {/* Slovíčko dne */}
            <button
              type="button"
              onClick={() => {
                setWotdRevealed(false);
                setWotdOpen(true);
              }}
              className="group flex items-center justify-between rounded-2xl border-2 border-rose-200 bg-rose-50/95 p-4 text-left shadow-xs transition-transform hover:-translate-y-0.5 active:scale-[0.99] dark:border-rose-500/30 dark:bg-rose-950/40"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-rose-950 dark:text-rose-100">
                    {t.classroomUi.wordOfDay}
                  </p>
                  <p className="text-xs text-rose-700/80 dark:text-rose-300">
                    {wotdEntry?.item.term ?? '—'}
                  </p>
                </div>
              </div>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                  wotdDoneToday
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : 'border-rose-300 bg-white dark:bg-transparent'
                }`}
                aria-label={wotdDoneToday ? t.classroomUi.wordOfDayDone : undefined}
              >
                {wotdDoneToday && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
            </button>

            {/* QuickGames / Rychlé hry */}
            <button
              type="button"
              onClick={() => setQuickGamesOpen(true)}
              className="group flex items-center justify-between rounded-2xl border-2 border-cyan-200 bg-cyan-50/95 p-4 text-left shadow-xs transition-transform hover:-translate-y-0.5 active:scale-[0.99] dark:border-cyan-500/30 dark:bg-cyan-950/40"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white shadow-xs">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">
                    {t.classroomUi.quickGames}
                  </p>
                  <p className="text-xs font-medium text-cyan-800/80 dark:text-cyan-300">
                    {t.classroomUi.gamesAvailable(6)}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-cyan-700 transition-transform group-hover:translate-x-0.5 dark:text-cyan-300" />
            </button>

            {/* Příběhy a kontext */}
            <button
              type="button"
              onClick={() => {
                setStoryIndex(0);
                setStoriesOpen(true);
              }}
              className="group flex items-center justify-between rounded-2xl border-2 border-indigo-200 bg-indigo-50/95 p-4 text-left shadow-xs transition-transform hover:-translate-y-0.5 active:scale-[0.99] dark:border-indigo-500/30 dark:bg-indigo-950/40"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-indigo-950 dark:text-indigo-100">
                    {t.classroomUi.aiStories}
                  </p>
                  <p className="text-xs text-indigo-800/80 dark:text-indigo-300">
                    {t.classroomUi.aiStoriesSub}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-indigo-700 transition-transform group-hover:translate-x-0.5 dark:text-indigo-300" />
            </button>
          </div>
        </section>

        {/* 3. SEKCE MŮJ PŘEHLED */}
        <section aria-labelledby="overview-heading" className="space-y-3">
          <h2
            id="overview-heading"
            className="text-xs font-bold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400"
          >
            {t.classroomUi.myOverviewTitle}
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* Aktivní dny + Dnes získáno X bodů */}
            <div className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-amber-200 bg-white shadow-xs dark:border-amber-500/30 dark:bg-[#111827]">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                    <Flame className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {t.classroomUi.activeDays}
                    </p>
                    <p className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                      {user.dailyStreak}{' '}
                      <span className="text-sm font-medium text-slate-500">
                        {t.dashboard.consecutiveDays(user.dailyStreak)}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <div
                data-testid="today-points-strip"
                className="border-t border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                {t.classroomUi.todayEarned(todayEarned)}
              </div>
            </div>

            {/* Moje grafy */}
            <button
              type="button"
              onClick={() => setChartsOpen(true)}
              className="group flex items-center justify-between rounded-2xl border-2 border-purple-200 bg-purple-50/95 p-4 text-left shadow-xs transition-transform hover:-translate-y-0.5 active:scale-[0.99] dark:border-purple-500/30 dark:bg-purple-950/40"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-purple-950 dark:text-purple-100">
                    {t.classroomUi.myCharts}
                  </p>
                  <p className="text-xs text-purple-800/80 dark:text-purple-300">
                    {t.classroomUi.chartsSub}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-purple-700 transition-transform group-hover:translate-x-0.5 dark:text-purple-300" />
            </button>
          </div>
        </section>

        {/* 4. SEKCE SEZNAM BALÍKŮ */}
        <section
          aria-labelledby="package-list-heading"
          className="space-y-4 rounded-3xl border border-black/[0.08] bg-white/95 p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#111827]"
        >
          {/* Heading + Filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="package-list-heading"
              className="text-xl font-bold text-slate-900 dark:text-white"
            >
              {t.classroomUi.packageListTitle}
            </h2>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <label htmlFor="package-filter-input" className="sr-only">
                {t.classroomUi.filterPlaceholder}
              </label>
              <input
                id="package-filter-input"
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={t.classroomUi.filterPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label={t.common.close}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Green info banner */}
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{t.classroomUi.repeatBanner}</span>
          </div>

          {/* 2 Tabs: Ke splnění (N) & K procvičování (N) */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setPackageTab('todo')}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-colors ${
                packageTab === 'todo'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1e293b] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {t.classroomUi.tabToComplete(toCompletePackages.length)}
            </button>
            <button
              type="button"
              onClick={() => setPackageTab('practice')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-colors ${
                packageTab === 'practice'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1e293b] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              <Gamepad2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t.classroomUi.tabForPractice(practicePackages.length)}</span>
            </button>
          </div>

          {/* Package Cards List */}
          {filteredPackages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center dark:border-slate-700">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t.dashboard.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.dashboard.emptySubtitle}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPackages.map(({ pkg, items, prog, masteryState }) => {
                const isCompleted = masteryState === 'completed';
                const isMultiChecked = selectedMultiIds.has(pkg.id);
                const cardDiff = cardDifficulties[pkg.id] ?? '1pt';

                return (
                  <article
                    key={pkg.id}
                    data-testid={`package-card-${pkg.id}`}
                    className={`rounded-2xl border-2 p-4 sm:p-5 transition-colors ${
                      isCompleted
                        ? 'border-emerald-300 bg-emerald-50/85 dark:border-emerald-500/40 dark:bg-emerald-950/25'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {multiSelectActive && (
                          <input
                            type="checkbox"
                            checked={isMultiChecked}
                            onChange={() => toggleMultiId(pkg.id)}
                            aria-label={`Vybrat balík ${pkg.title}`}
                            className="mt-1 h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                              {pkg.title}
                            </h3>
                            {items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setWordListPkg(pkg)}
                                title={t.classroomUi.wordListTitle}
                                data-testid={`pkg-wordlist-${pkg.id}`}
                                aria-label={`${t.classroomUi.wordListTitle} — ${pkg.title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#2563c9] text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
                              >
                                <Search className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-mono-tabular">
                              <Layers className="h-3.5 w-3.5" />
                              {t.dashboard.cardsCount(items.length)}
                            </span>
                            <span>·</span>
                            <span className="font-mono-tabular">{pkg.targetLang}</span>
                            {prog && prog.completedSessions > 0 && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                  {t.dashboard.completedCount(prog.completedSessions)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Top-right Mastery Indicator: Splněno + 3 Hexagons */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        {isCompleted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <Trophy className="h-3 w-3" />
                            <span>{t.classroomUi.completedBadge}</span>
                          </span>
                        )}
                        <HexagonMasteryRow state={masteryState} />
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                      {/* Compact 1 Bod / 2 Body mode pill */}
                      <div
                        className="inline-flex rounded-xl border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.1] dark:bg-slate-800"
                        role="group"
                        aria-label={`${t.dashboard.difficultyLabel} — ${pkg.title}`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCardDifficulties((p) => ({ ...p, [pkg.id]: '1pt' }))
                          }
                          aria-pressed={cardDiff === '1pt'}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            cardDiff === '1pt'
                              ? 'bg-orange-500 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {t.practice.sliderOnePt}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCardDifficulties((p) => ({ ...p, [pkg.id]: '2pt' }))
                          }
                          aria-pressed={cardDiff === '2pt'}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            cardDiff === '2pt'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {t.practice.sliderTwoPts}
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={items.length === 0}
                        onClick={() => launchDifficulty(pkg, cardDiff)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#2563c9] px-5 py-2 text-sm font-bold text-white shadow-sm transition-transform hover:bg-blue-700 active:scale-[0.98] disabled:opacity-40"
                      >
                        <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.classroomUi.practiceBtn}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Legend + Show count [5] [10] [Všechny] */}
          <div className="flex flex-col gap-3 border-t border-black/[0.06] pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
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

            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>{t.classroomUi.showLabel}</span>
              {([5, 10, 'all'] as const).map((lim) => (
                <button
                  key={String(lim)}
                  type="button"
                  onClick={() => setDisplayLimit(lim)}
                  className={`rounded-lg px-2.5 py-1 font-mono-tabular transition-colors ${
                    displayLimit === lim
                      ? 'bg-[#2563c9] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {lim === 'all' ? t.classroomUi.showAll : lim}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-package practice button */}
          <div className="pt-1">
            {!multiSelectActive ? (
              <button
                type="button"
                disabled={classPackages.length === 0}
                onClick={() => {
                  setMultiSelectActive(true);
                  setSelectedMultiIds(new Set(classPackages.slice(0, 2).map((p) => p.id)));
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2563c9] px-5 py-3 text-sm font-bold text-white shadow-sm transition-transform hover:bg-blue-700 active:scale-[0.99] disabled:opacity-40"
              >
                <Layers className="h-4 w-4" />
                <span>{t.classroomUi.practiceMultipleBtn}</span>
              </button>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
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
                  className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-40"
                >
                  <Gamepad2 className="h-4 w-4" />
                  <span>{t.classroomUi.practiceSelectedBtn(selectedMultiIds.size)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMultiSelectActive(false)}
                  className="min-h-[46px] rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {t.classroomUi.cancelMultiSelect}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* 5. SEKCE ŽEBŘÍČEK TŘÍDY (Pódium) */}
        <section
          aria-labelledby="podium-heading"
          className="space-y-5 rounded-3xl border border-black/[0.08] bg-white/95 p-5 shadow-sm sm:p-6 dark:border-white/[0.08] dark:bg-[#111827]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="podium-heading"
                  className="text-lg font-bold text-slate-900 dark:text-white"
                >
                  {t.classroomUi.classLeaderboardTitle}
                </h2>
                {myRankEntry && (
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {t.classroomUi.yourPlace(myRankEntry.rank, leaderboardEntries.length)}
                  </p>
                )}
              </div>
            </div>

            {myRankEntry && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 font-mono-tabular text-xs font-bold text-amber-900 dark:bg-amber-950/40 dark:border-amber-500/30 dark:text-amber-200">
                {myRankEntry.classPoints.toLocaleString('cs-CZ')} {t.common.pts}
              </div>
            )}
          </div>

          {/* 3-Step Visual Podium */}
          {podiumTop3.length > 0 && (
            <div className="grid grid-cols-3 items-end gap-2 sm:gap-4 pt-3">
              {/* 2nd Place (Left) */}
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
                        <p className="mt-1.5 max-w-full truncate text-xs font-bold text-slate-900 dark:text-white">
                          {second.displayName}
                        </p>
                        <p className="font-mono-tabular text-[11px] font-semibold text-slate-500">
                          {second.classPoints.toLocaleString('cs-CZ')}
                        </p>
                        <div className="mt-2 flex h-20 w-full flex-col items-center justify-center rounded-t-2xl bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                          <span className="text-xl" aria-hidden="true">🥈</span>
                          <span className="font-mono-tabular text-xs font-bold">2.</span>
                        </div>
                      </>
                    ) : (
                      <div className="h-20 w-full rounded-t-2xl bg-slate-100 dark:bg-slate-800/40" />
                    )}
                  </div>
                );
              })()}

              {/* 1st Place (Center, Tallest Gold) */}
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
                        <p className="mt-1.5 max-w-full truncate text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {first.displayName}
                        </p>
                        <p className="font-mono-tabular text-xs font-bold text-amber-600 dark:text-amber-400">
                          {first.classPoints.toLocaleString('cs-CZ')}
                        </p>
                        <div className="mt-2 flex h-28 w-full flex-col items-center justify-center rounded-t-2xl bg-amber-400 text-amber-950 shadow-sm">
                          <span className="text-2xl" aria-hidden="true">🥇</span>
                          <span className="font-mono-tabular text-xs font-bold">1.</span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* 3rd Place (Right) */}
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
                        <p className="mt-1.5 max-w-full truncate text-xs font-bold text-slate-900 dark:text-white">
                          {third.displayName}
                        </p>
                        <p className="font-mono-tabular text-[11px] font-semibold text-slate-500">
                          {third.classPoints.toLocaleString('cs-CZ')}
                        </p>
                        <div className="mt-2 flex h-16 w-full flex-col items-center justify-center rounded-t-2xl bg-amber-700/20 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                          <span className="text-lg" aria-hidden="true">🥉</span>
                          <span className="font-mono-tabular text-xs font-bold">3.</span>
                        </div>
                      </>
                    ) : (
                      <div className="h-16 w-full rounded-t-2xl bg-slate-100 dark:bg-slate-800/40" />
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Action Buttons: Zobrazit celý žebříček > & < Zpět */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pt-2">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="order-2 sm:order-1 min-h-[42px] rounded-xl border border-amber-200 bg-amber-50 px-5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"
            >
              {t.classroomUi.backBtn}
            </button>
            <button
              type="button"
              onClick={onNavigateLeaderboard}
              className="order-1 sm:order-2 min-h-[42px] flex-1 sm:flex-initial rounded-xl bg-emerald-600 px-6 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-emerald-500"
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.classroomUi.myNotes}
                </h3>
                <button
                  type="button"
                  onClick={() => setNotesOpen(false)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <textarea
                rows={6}
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                placeholder={t.classroomUi.notesPlaceholder}
                className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-600">
                  {notesSavedToast ? t.classroomUi.notesSaved : ''}
                </span>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="rounded-xl bg-[#2563c9] px-5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  {t.common.save}
                </button>
              </div>
            </div>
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{t.classroomUi.wordOfDay}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setWotdOpen(false)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 rounded-2xl bg-rose-50 p-6 text-center dark:bg-rose-950/30">
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {wotdEntry.item.term}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    speakWord(wotdEntry.item.term, wotdEntry.pkg?.targetLang ?? 'es-ES')
                  }
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
                >
                  <Volume2 className="h-3.5 w-3.5 text-blue-600" />
                  <span>{t.practice.pronounce}</span>
                </button>

                {wotdRevealed && (
                  <div className="mt-4 border-t border-rose-200 pt-4">
                    <p className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                      {wotdEntry.item.translation}
                    </p>
                    {wotdEntry.item.exampleSentence && (
                      <p className="mt-1 text-xs italic text-slate-600 dark:text-slate-300">
                        „{wotdEntry.item.exampleSentence}“
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 flex gap-2">
                {!wotdRevealed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWotdRevealed(true);
                      handleCompleteWotd();
                    }}
                    className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-500"
                  >
                    Zobrazit překlad a splnit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWotdOpen(false)}
                    className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
                  >
                    {t.common.done} ✓
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: QuickGames launcher */}
      <AnimatePresence>
        {quickGamesOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.classroomUi.quickGames}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.classroomUi.quickGames}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickGamesOpen(false)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(
                  [
                    { type: 'A_choice', label: t.practice.modeTypeLabels.A_choice },
                    { type: 'B_spelling', label: t.practice.modeTypeLabels.B_spelling },
                    { type: 'C_pexeso', label: t.practice.modeTypeLabels.C_pexeso },
                    { type: 'D_pairs', label: t.practice.modeTypeLabels.D_pairs },
                    { type: 'E_missing_letters', label: t.practice.modeTypeLabels.E_missing_letters },
                    { type: 'F_visual', label: t.practice.modeTypeLabels.F_visual },
                  ] as Array<{ type: EightModeType; label: string }>
                ).map((game) => {
                  const targetPkg = classPackages[0] ?? packages[0];
                  return (
                    <button
                      key={game.type}
                      type="button"
                      disabled={!targetPkg}
                      onClick={() => {
                        if (targetPkg) {
                          setQuickGamesOpen(false);
                          launchDifficulty(targetPkg, '1pt', game.type);
                        }
                      }}
                      className="flex items-center justify-between rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-left text-xs font-bold text-cyan-950 hover:bg-cyan-100 dark:border-cyan-500/30 dark:bg-cyan-950/30 dark:text-cyan-100"
                    >
                      <span>{game.label}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.classroomUi.storyModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setStoriesOpen(false)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {storyCards.length > 0 ? (
                (() => {
                  const card = storyCards[storyIndex % storyCards.length];
                  return (
                    <div className="mt-4 space-y-4">
                      <div className="rounded-2xl bg-indigo-50 p-5 dark:bg-indigo-950/40">
                        <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                          {card.item.term} · {card.item.translation}
                        </p>
                        <p className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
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
                          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-indigo-600" />
                          <span>{t.practice.pronounce} ({card.item.term})</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStoryIndex((prev) => (prev + 1) % storyCards.length)
                        }
                        className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-500"
                      >
                        {t.classroomUi.nextStoryCard} ({(storyIndex % storyCards.length) + 1}/{storyCards.length})
                      </button>
                    </div>
                  );
                })()
              ) : (
                <p className="mt-4 text-sm text-slate-500">{t.dashboard.emptyTitle}</p>
              )}
            </div>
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t.classroomUi.chartsModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setChartsOpen(false)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-purple-50 p-3 dark:bg-purple-950/30">
                  <p className="font-mono-tabular text-xl font-bold text-purple-800 dark:text-purple-200">
                    {progress.reduce((acc, p) => acc + p.masteredItems, 0)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t.classroomUi.totalMasteredLabel}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
                  <p className="font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-300">
                    {progress.length > 0
                      ? Math.max(...progress.map((p) => p.bestAccuracy))
                      : 0}
                    %
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t.classroomUi.bestAccuracyLabel}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30">
                  <p className="font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-300">
                    {progress.reduce((acc, p) => acc + p.completedSessions, 0)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {t.classroomUi.sessionsCompletedLabel}
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2.5 max-h-60 overflow-y-auto">
                {packagesWithMeta.map(({ pkg, items, prog }) => {
                  const pct =
                    items.length > 0 && prog
                      ? Math.min(100, Math.round((prog.masteredItems / items.length) * 100))
                      : 0;
                  return (
                    <div key={pkg.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span className="truncate text-slate-800 dark:text-slate-200">
                          {pkg.title}
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          {pct}% ({prog?.bestAccuracy ?? 0}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-purple-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 6: Přehled slovíček v balíku (Magnifier button) */}
      <AnimatePresence>
        {wordListPkg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${t.classroomUi.wordListTitle} — ${wordListPkg.title}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {wordListPkg.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.classroomUi.wordListTitle} · {wordListPkg.targetLang}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWordListPkg(null)}
                  aria-label={t.common.close}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ul className="mt-4 max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {wordListItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {item.term}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.translation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(item.term, wordListPkg.targetLang)}
                      aria-label={`${t.practice.pronounce} ${item.term}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
