import React, { useId, useMemo, useState } from 'react';
import { Crown, Flame, Trophy } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { Classroom, LeaderboardEntry, Profile } from '../types';
import { CONTENT_SLIDE_TRANSITION, SlidingPill } from './SlidingControls';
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
  const timeframeGroupId = useId();
  const classGroupId = useId();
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

  const top3 = entries.slice(0, 3);

  return (
    <div className="pb-mobile-nav mx-auto max-w-[1440px] px-3.5 py-5 sm:px-8 sm:py-10">
      <div className="space-y-6 rounded-[1.75rem] border border-[#e2e6e3] bg-[#f5f6f4] p-4 sm:space-y-7 sm:rounded-[2rem] sm:p-9">
        <div className="flex flex-col gap-5 border-b border-[#e2e6e3] pb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7c3aed]">
              {t.nav.leaderboard}
            </p>
            <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111815] sm:text-5xl">
              {t.leaderboard.title}
            </h1>
            <p className="mt-2 text-sm text-[#5f6b65]">
              {t.leaderboard.subtitle}
            </p>
          </div>

          <LayoutGroup id={timeframeGroupId}>
            <div
              role="group"
              aria-label={t.nav.leaderboard}
              className="inline-flex items-center gap-1 self-start rounded-full border border-[#e2e6e3] bg-[#ffffff] p-1 sm:self-auto"
            >
              <button
                type="button"
                onClick={() => setTimeframe('week')}
                aria-pressed={timeframe === 'week'}
                className={`relative min-h-[44px] rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] ${
                  timeframe === 'week'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {timeframe === 'week' && (
                  <SlidingPill layoutId={`${timeframeGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.leaderboard.thisWeek}</span>
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('all')}
                aria-pressed={timeframe === 'all'}
                className={`relative min-h-[44px] rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] ${
                  timeframe === 'all'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {timeframe === 'all' && (
                  <SlidingPill layoutId={`${timeframeGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.leaderboard.allTime}</span>
              </button>
            </div>
          </LayoutGroup>
        </div>

        {classes.length > 0 && (
          <LayoutGroup id={classGroupId}>
            <div className="flex flex-wrap items-center gap-2">
              {classes.map((cls) => {
                const isSelected = activeClassId === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClassId(cls.id)}
                    aria-pressed={isSelected}
                    className={`relative min-h-[44px] rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] ${
                      isSelected
                        ? 'text-[#ffffff]'
                        : 'border border-[#e2e6e3] bg-[#ffffff] text-[#5f6b65] hover:border-[#0e3b2c] hover:text-[#111815]'
                    }`}
                  >
                    {isSelected && <SlidingPill layoutId={`${classGroupId}-pill`} />}
                    <span className="relative z-10">{cls.name}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${activeClassId}-${timeframe}`}
            initial={{ opacity: 0, x: timeframe === 'week' ? -12 : 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: timeframe === 'week' ? 12 : -12 }}
            transition={CONTENT_SLIDE_TRANSITION}
            className="space-y-6 sm:space-y-7"
          >
            {/* Top 3 Podium Cards */}
            {top3.length > 0 && (
              <div className="grid grid-cols-3 items-end gap-2 pt-2 sm:gap-5">
            {/* 2nd */}
            <div className="flex flex-col items-center text-center">
              {top3[1] ? (
                <>
                  <UserAvatarWithStatus
                    name={top3[1].displayName}
                    isOnline={onlineUserIds.has(top3[1].userId)}
                    onlineLabel={t.common.online}
                    offlineLabel={t.common.offline}
                    highlight={top3[1].userId === currentUser.id}
                  />
                  <p className="mt-2 max-w-full truncate text-xs font-bold text-[#111815] sm:text-sm">
                    {top3[1].displayName}
                  </p>
                  <p className="tabular-nums text-xs font-semibold text-[#7c3aed]">
                    {(timeframe === 'week'
                      ? top3[1].weeklyClassPoints
                      : top3[1].classPoints
                    ).toLocaleString('cs-CZ')}
                  </p>
                  <div className="mt-3 flex h-24 w-full flex-col items-center justify-center rounded-t-2xl border border-b-0 border-[#7c3aed]/35 bg-[#ffffff]">
                    <span className="text-2xl font-bold text-[#7c3aed]">2</span>
                  </div>
                </>
              ) : (
                <div className="h-24 w-full rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]/60" />
              )}
            </div>

            {/* 1st */}
            <div className="flex flex-col items-center text-center">
              {top3[0] && (
                <>
                  <div className="mb-1 flex items-center justify-center text-[#15803d]">
                    <Crown className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <UserAvatarWithStatus
                    name={top3[0].displayName}
                    isOnline={onlineUserIds.has(top3[0].userId)}
                    onlineLabel={t.common.online}
                    offlineLabel={t.common.offline}
                    highlight={top3[0].userId === currentUser.id}
                  />
                  <p className="mt-2 max-w-full truncate text-xs font-bold text-[#0e3b2c] sm:text-sm">
                    {top3[0].displayName}
                  </p>
                  <p className="tabular-nums text-xs font-bold text-[#15803d]">
                    {(timeframe === 'week'
                      ? top3[0].weeklyClassPoints
                      : top3[0].classPoints
                    ).toLocaleString('cs-CZ')}
                  </p>
                  <div className="mt-3 flex h-32 w-full flex-col items-center justify-center rounded-t-2xl bg-[#0e3b2c]">
                    <span className="text-3xl font-bold text-[#bef264]">1</span>
                  </div>
                </>
              )}
            </div>

            {/* 3rd */}
            <div className="flex flex-col items-center text-center">
              {top3[2] ? (
                <>
                  <UserAvatarWithStatus
                    name={top3[2].displayName}
                    isOnline={onlineUserIds.has(top3[2].userId)}
                    onlineLabel={t.common.online}
                    offlineLabel={t.common.offline}
                    highlight={top3[2].userId === currentUser.id}
                  />
                  <p className="mt-2 max-w-full truncate text-xs font-bold text-[#111815] sm:text-sm">
                    {top3[2].displayName}
                  </p>
                  <p className="tabular-nums text-xs font-semibold text-[#5f6b65]">
                    {(timeframe === 'week'
                      ? top3[2].weeklyClassPoints
                      : top3[2].classPoints
                    ).toLocaleString('cs-CZ')}
                  </p>
                  <div className="mt-3 flex h-20 w-full flex-col items-center justify-center rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]">
                    <span className="text-xl font-bold text-[#5f6b65]">3</span>
                  </div>
                </>
              ) : (
                <div className="h-20 w-full rounded-t-2xl border border-b-0 border-[#e2e6e3] bg-[#ffffff]/60" />
              )}
            </div>
          </div>
        )}

        {entries.length === 0 ? (
          <div className="rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-12 text-center">
            <Trophy className="mx-auto h-8 w-8 text-[#5f6b65]" aria-hidden="true" />
            <h2 className="mt-4 text-xl font-bold text-[#111815]">
              {t.leaderboard.emptyTitle}
            </h2>
            <p className="mt-1.5 text-xs text-[#5f6b65]">
              {t.leaderboard.emptySubtitle}
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff]">
            <div className="grid grid-cols-[40px_minmax(0,1fr)_52px_64px] gap-1.5 border-b border-[#e2e6e3] bg-[#f5f6f4]/60 px-3.5 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5f6b65] sm:grid-cols-12 sm:gap-0 sm:px-6 sm:py-3.5 sm:text-[11px]">
              <div className="sm:col-span-1">{t.leaderboard.colRank}</div>
              <div className="sm:col-span-7">{t.leaderboard.colLearner}</div>
              <div className="text-right sm:col-span-2">{t.leaderboard.colStreak}</div>
              <div className="text-right sm:col-span-2">{t.leaderboard.colPoints}</div>
            </div>

            <ul className="divide-y divide-[#e2e6e3]">
              {entries.map((entry) => {
                const isSelf = entry.userId === currentUser.id;
                const score =
                  timeframe === 'week' ? entry.weeklyClassPoints : entry.classPoints;
                const rankColor =
                  entry.rank === 1
                    ? 'text-[#15803d]'
                    : entry.rank === 2
                      ? 'text-[#7c3aed]'
                      : 'text-[#5f6b65]';

                return (
                  <li
                    key={entry.userId}
                    className={`grid grid-cols-[40px_minmax(0,1fr)_52px_64px] items-center gap-1.5 px-3.5 py-3.5 text-sm transition-colors sm:grid-cols-12 sm:gap-0 sm:px-6 sm:py-4 ${
                      isSelf
                        ? 'bg-[#dcfce7]/40'
                        : 'hover:bg-[#f5f6f4]/70'
                    }`}
                  >
                    <div
                      className={`tabular-nums text-xs font-bold sm:col-span-1 ${rankColor}`}
                    >
                      #{entry.rank}
                    </div>

                    <div className="flex min-w-0 items-center gap-2.5 sm:col-span-7 sm:gap-3.5">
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

                    <div className="flex items-center justify-end gap-1 tabular-nums text-xs font-semibold text-[#5f6b65] sm:col-span-2 sm:gap-1.5">
                      <Flame
                        className={`h-3.5 w-3.5 shrink-0 ${
                          entry.dailyStreak > 0 ? 'text-[#7c3aed]' : 'text-[#5f6b65]/40'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {entry.dailyStreak}
                        {t.common.daysShort}
                      </span>
                    </div>

                    <div className="text-right tabular-nums text-xs font-bold text-[#0e3b2c] sm:col-span-2 sm:text-sm">
                      {score.toLocaleString('cs-CZ')}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
