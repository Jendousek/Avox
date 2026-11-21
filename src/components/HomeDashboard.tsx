import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Flame,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type {
  Classroom,
  ExerciseMode,
  Profile,
  UserMistake,
  UserProgress,
  VocabItem,
  VocabPackage,
} from '../types';
import { speakWord } from '../utils/sound';

interface HomeDashboardProps {
  user: Profile;
  classes: Classroom[];
  packages: VocabPackage[];
  vocabItems: VocabItem[];
  progress: UserProgress[];
  mistakes: UserMistake[];
  onStartPractice: (pkg: VocabPackage, mode: ExerciseMode) => void;
  onStartPracticeMistakes: (mode: ExerciseMode) => void;
  onJoinClass: (code: string) => Promise<void>;
  t: Translations;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  user,
  classes,
  packages,
  vocabItems,
  progress,
  mistakes,
  onStartPractice,
  onStartPracticeMistakes,
  onJoinClass,
  t,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [selectedMode, setSelectedMode] = useState<ExerciseMode>('mixed');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [expandedPkgId, setExpandedPkgId] = useState<string | null>(null);

  const modeOptions: Array<{ id: ExerciseMode; label: string }> = [
    { id: 'mixed', label: t.dashboard.modes.mixed },
    { id: 'flashcard', label: t.dashboard.modes.flashcard },
    { id: 'multiple_choice', label: t.dashboard.modes.multiple_choice },
    { id: 'smart_translate', label: t.dashboard.modes.smart_translate },
    { id: 'letter_builder', label: t.dashboard.modes.letter_builder },
    { id: 'speed_match', label: t.dashboard.modes.speed_match },
  ];

  const visiblePackages =
    selectedClassId === 'all'
      ? packages
      : packages.filter((p) => p.classId === selectedClassId);

  const primaryPackage = visiblePackages[0] ?? packages[0] ?? null;

  const progressMap = new Map(progress.map((pr) => [pr.packageId, pr]));
  const classMap = new Map(classes.map((c) => [c.id, c]));

  const mistakeVocabCount = useMemo(() => {
    const validIds = new Set(vocabItems.map((v) => v.id));
    const unique = new Set(
      mistakes.filter((m) => validIds.has(m.vocabItemId)).map((m) => m.vocabItemId)
    );
    return unique.size;
  }, [mistakes, vocabItems]);

  const daysTowardFreeze = user.dailyStreak % 7;
  const freezeProgressPct =
    user.dailyStreak > 0 && daysTowardFreeze === 0
      ? 100
      : Math.round((daysTowardFreeze / 7) * 100);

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
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : t.dashboard.enterCodeError);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      {/* Top Focal Anchor & Daily Streak Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="lg:col-span-8 flex flex-col justify-between rounded-xl border border-black/[0.06] bg-white p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[#111827]"
        >
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{user.displayName}</span>
              <span aria-hidden="true">·</span>
              <span>{t.dashboard.activeClasses(classes.length)}</span>
              <span aria-hidden="true">·</span>
              <span>{t.dashboard.vocabLessons(packages.length)}</span>
            </div>

            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
              {primaryPackage
                ? t.dashboard.continueWith(primaryPackage.title)
                : t.dashboard.joinToBegin}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {primaryPackage
                ? primaryPackage.description || t.dashboard.defaultPkgDesc
                : t.dashboard.noClassDesc}
            </p>
          </div>

          <div className="mt-6 flex flex-col gap-4 border-t border-black/[0.06] pt-6 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Practice mode">
              {modeOptions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMode(m.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedMode === m.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {primaryPackage && (
              <button
                type="button"
                onClick={() => onStartPractice(primaryPackage, selectedMode)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-indigo-500 active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <span>{t.dashboard.startPractice}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </motion.section>

        {/* Daily Streak & Freeze Card */}
        <section className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.dashboard.dailyStreak}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="font-mono-tabular">{t.dashboard.freezesCount(user.streakFreezes)}</span>
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-2.5">
              <Flame className="h-7 w-7 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="font-mono-tabular text-4xl font-bold text-slate-900 dark:text-slate-50">
                {user.dailyStreak}
              </span>
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {t.dashboard.consecutiveDays(user.dailyStreak)}
              </span>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{t.dashboard.nextFreeze}</span>
              <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-300">
                {daysTowardFreeze === 0 && user.dailyStreak > 0 ? 7 : daysTowardFreeze}/7 {t.common.daysShort}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-500 transition-all duration-300"
                style={{ width: `${freezeProgressPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.streakHint}
            </p>
          </div>
        </section>
      </div>

      {/* Practice Mistakes (Adaptive Drill) Card */}
      <section
        aria-label={t.dashboard.practiceMistakes}
        className="flex flex-col gap-4 rounded-xl border border-black/[0.06] bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08] dark:bg-[#111827]"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.dashboard.practiceMistakes}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {mistakeVocabCount > 0
                ? t.dashboard.mistakesReadyCount(mistakeVocabCount)
                : t.dashboard.mistakesEmpty}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={mistakeVocabCount === 0}
          onClick={() => onStartPracticeMistakes(selectedMode)}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-black/[0.08] bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.1] dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0"
        >
          <span>{t.dashboard.practiceMistakes}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* Classroom Filter + Join Code Bar */}
      <div className="flex flex-col gap-4 border-b border-black/[0.06] pb-5 dark:border-white/[0.08] lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedClassId('all')}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              selectedClassId === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            {t.dashboard.allClassrooms}
          </button>
          {classes.map((cls) => (
            <button
              key={cls.id}
              type="button"
              onClick={() => setSelectedClassId(cls.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedClassId === cls.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {cls.name}
            </button>
          ))}
        </div>

        <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
          <label htmlFor="join-class-code" className="sr-only">
            {t.dashboard.joinPlaceholder}
          </label>
          <input
            id="join-class-code"
            type="text"
            maxLength={6}
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder={t.dashboard.joinPlaceholder}
            className="font-mono-tabular w-48 rounded-lg border border-black/[0.08] bg-white px-3 py-2 text-xs tracking-wider text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={joining}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#111827] dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{joining ? t.dashboard.joining : t.dashboard.joinClass}</span>
          </button>
        </form>
      </div>

      {(joinError || joinSuccess) && (
        <div
          role={joinError ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            joinError
              ? 'border-red-500/20 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-500/20 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {joinError || joinSuccess}
        </div>
      )}

      {/* Vocabulary Lessons Grid */}
      <section aria-labelledby="lessons-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="lessons-heading"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {t.dashboard.assignedSets}
          </h2>
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {t.dashboard.setsCount(visiblePackages.length)}
          </span>
        </div>

        {visiblePackages.length === 0 ? (
          <div className="rounded-xl border border-black/[0.06] bg-white p-10 text-center dark:border-white/[0.08] dark:bg-[#111827]">
            <BookOpen className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.dashboard.emptyTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t.dashboard.emptySubtitle}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visiblePackages.map((pkg) => {
              const pkgItems = vocabItems
                .filter((v) => v.packageId === pkg.id)
                .sort((a, b) => a.position - b.position);
              const itemsCount = pkgItems.length;
              const cls = classMap.get(pkg.classId);
              const prog = progressMap.get(pkg.id);
              const masteryPct =
                itemsCount > 0 && prog
                  ? Math.min(100, Math.round((prog.masteredItems / itemsCount) * 100))
                  : 0;
              const isWordsOpen = expandedPkgId === pkg.id;

              return (
                <article
                  key={pkg.id}
                  className="flex flex-col justify-between rounded-xl border border-black/[0.06] bg-white p-5 transition-colors hover:border-black/[0.14] dark:border-white/[0.08] dark:bg-[#111827] dark:hover:border-white/[0.16]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{cls?.name ?? ''}</span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        <span>{pkg.targetLang}</span>
                      </span>
                    </div>

                    <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {pkg.title}
                    </h3>
                    {pkg.description && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {pkg.description}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.dashboard.cardsCount(itemsCount)}
                      </span>
                      {pkg.dueDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono-tabular">
                            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                            {t.dashboard.duePrefix(pkg.dueDate)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 space-y-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        {t.dashboard.mastery}
                      </span>
                      <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                        {masteryPct}%{prog ? ` · ${t.dashboard.bestPrefix(prog.bestAccuracy)}` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${masteryPct}%` }}
                      />
                    </div>

                    {isWordsOpen && pkgItems.length > 0 && (
                      <ul className="max-h-48 divide-y divide-black/[0.05] overflow-y-auto rounded-lg border border-black/[0.06] bg-slate-50/70 px-3 py-1 dark:divide-white/[0.06] dark:border-white/[0.08] dark:bg-slate-900/50">
                        {pkgItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="text-slate-600 dark:text-slate-400">
                                {item.term}
                              </span>
                              <span className="mx-1.5 text-slate-400">→</span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.translation}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakWord(item.translation, pkg.targetLang)}
                              aria-label={`${t.practice.pronounce} ${item.translation}`}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={itemsCount === 0}
                        onClick={() => onStartPractice(pkg, selectedMode)}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        <span>{t.dashboard.practiceSet}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {itemsCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPkgId(isWordsOpen ? null : pkg.id)
                          }
                          aria-label={isWordsOpen ? t.dashboard.hideWords : t.dashboard.viewWords}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-black/[0.08] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <span>
                            {isWordsOpen ? t.dashboard.hideWords : t.dashboard.viewWords}
                          </span>
                          {isWordsOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
