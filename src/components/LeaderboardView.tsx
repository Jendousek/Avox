import React, { useMemo, useState } from 'react';
import { Flame, Trophy } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Classroom, LeaderboardEntry, Profile } from '../types';
import { UserAvatarWithStatus } from './UserAvatarWithStatus';

interface LeaderboardViewProps {
  currentUser: Profile;
  classes: Classroom[];
  onlineUserIds: Set<string>;
  getLeaderboard: (classId: string, timeframe: 'week' | 'all') => LeaderboardEntry[];
  t: Translations;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  currentUser,
  classes,
  onlineUserIds,
  getLeaderboard,
  t,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id ?? ''
  );
  const [timeframe, setTimeframe] = useState<'week' | 'all'>('week');

  const activeClassId =
    classes.find((c) => c.id === selectedClassId)?.id ?? classes[0]?.id ?? '';

  const entries = useMemo(() => {
    if (!activeClassId) return [];
    return getLeaderboard(activeClassId, timeframe);
  }, [activeClassId, timeframe, getLeaderboard]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {t.leaderboard.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.leaderboard.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTimeframe('week')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              timeframe === 'week'
                ? 'bg-white text-slate-900 dark:bg-[#111827] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.leaderboard.thisWeek}
          </button>
          <button
            type="button"
            onClick={() => setTimeframe('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              timeframe === 'all'
                ? 'bg-white text-slate-900 dark:bg-[#111827] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.leaderboard.allTime}
          </button>
        </div>
      </div>

      {classes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {classes.map((cls) => (
            <button
              key={cls.id}
              type="button"
              onClick={() => setSelectedClassId(cls.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeClassId === cls.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'border border-black/[0.08] bg-white text-slate-600 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#111827] dark:text-slate-300'
              }`}
            >
              {cls.name}
            </button>
          ))}
        </div>
      )}

      {entries.length === 0 ? (
        <div className="rounded-xl border border-black/[0.06] bg-white p-12 text-center dark:border-white/[0.08] dark:bg-[#111827]">
          <Trophy className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.leaderboard.emptyTitle}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.leaderboard.emptySubtitle}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#111827]">
          <div className="grid grid-cols-12 border-b border-black/[0.06] px-5 py-3 text-xs font-medium text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
            <div className="col-span-2 sm:col-span-1">{t.leaderboard.colRank}</div>
            <div className="col-span-6 sm:col-span-7">{t.leaderboard.colLearner}</div>
            <div className="col-span-2 text-right">{t.leaderboard.colStreak}</div>
            <div className="col-span-2 text-right">{t.leaderboard.colPoints}</div>
          </div>

          <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {entries.map((entry) => {
              const isSelf = entry.userId === currentUser.id;
              const score =
                timeframe === 'week' ? entry.weeklyClassPoints : entry.classPoints;

              return (
                <li
                  key={entry.userId}
                  className={`grid grid-cols-12 items-center px-5 py-3.5 text-sm transition-colors ${
                    isSelf
                      ? 'bg-indigo-50/60 dark:bg-indigo-950/25'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <div className="col-span-2 sm:col-span-1 font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                    #{entry.rank}
                  </div>

                  <div className="col-span-6 sm:col-span-7 flex items-center gap-3 min-w-0">
                    <UserAvatarWithStatus
                      name={entry.displayName}
                      isOnline={onlineUserIds.has(entry.userId)}
                      onlineLabel={t.common.online}
                      offlineLabel={t.common.offline}
                      highlight={isSelf}
                    />
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {entry.displayName}
                      {isSelf && (
                        <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
                          ({t.common.you})
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="col-span-2 flex items-center justify-end gap-1 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
                    <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>{entry.dailyStreak}{t.common.daysShort}</span>
                  </div>

                  <div className="col-span-2 text-right font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {score.toLocaleString()}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
