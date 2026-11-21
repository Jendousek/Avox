import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Classroom, OwnerStealthBoosts, Profile } from '../types';

interface StealthPointsModalProps {
  open: boolean;
  onClose: () => void;
  user: Profile;
  classes: Classroom[];
  boosts: OwnerStealthBoosts;
  onUpdateBoosts: (next: OwnerStealthBoosts) => void;
  onApplyPointAndStreakAdjustment: (payload: {
    pointDelta: number;
    newStreak: number | null;
    classId: string | null;
  }) => Promise<void>;
  t: Translations;
}

export const StealthPointsModal: React.FC<StealthPointsModalProps> = ({
  open,
  onClose,
  user,
  classes,
  boosts,
  onUpdateBoosts,
  onApplyPointAndStreakAdjustment,
  t,
}) => {
  const [pointDeltaStr, setPointDeltaStr] = useState('250');
  const [streakStr, setStreakStr] = useState(String(user.dailyStreak));
  const [selectedClassId, setSelectedClassId] = useState<string>(
    classes[0]?.id ?? ''
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStreakStr(String(user.dailyStreak));
      if (!selectedClassId && classes[0]?.id) {
        setSelectedClassId(classes[0].id);
      }
      setFeedback(null);
    }
  }, [open, user.dailyStreak, classes, selectedClassId]);

  if (!open) return null;

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDelta = Number.parseInt(pointDeltaStr, 10);
    const parsedStreak =
      streakStr.trim() === '' ? null : Number.parseInt(streakStr, 10);

    if (Number.isNaN(parsedDelta)) {
      return;
    }
    if (parsedStreak !== null && (Number.isNaN(parsedStreak) || parsedStreak < 0)) {
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await onApplyPointAndStreakAdjustment({
        pointDelta: parsedDelta,
        newStreak: parsedStreak,
        classId: selectedClassId || null,
      });
      setFeedback(t.stealth.balanceUpdated);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="points-breakdown-title"
    >
      <div className="w-full max-w-md rounded-xl border border-black/[0.06] bg-white p-6 dark:border-white/[0.08] dark:bg-[#111827]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="points-breakdown-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {t.stealth.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.stealth.currentTotal}:{' '}
              <span className="font-mono-tabular font-semibold">{user.lexiPoints}</span>{' '}
              {t.common.pts} · {t.stealth.weekly}:{' '}
              <span className="font-mono-tabular font-semibold">{user.weeklyPoints}</span>{' '}
              {t.common.pts}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleApply} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="stealth-point-delta"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.stealth.pointDeltaLabel}
              </label>
              <input
                id="stealth-point-delta"
                type="number"
                value={pointDeltaStr}
                onChange={(e) => setPointDeltaStr(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="stealth-streak-val"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.stealth.dailyStreakLabel}
              </label>
              <input
                id="stealth-streak-val"
                type="number"
                min={0}
                value={streakStr}
                onChange={(e) => setStreakStr(e.target.value)}
                className="font-mono-tabular mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {classes.length > 0 && (
            <div>
              <label
                htmlFor="stealth-class-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.stealth.syncToClass}
              </label>
              <select
                id="stealth-class-select"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">{t.stealth.globalOnly}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {saving ? t.stealth.applying : t.stealth.applyUpdate}
          </button>

          {feedback && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {feedback}
            </p>
          )}
        </form>

        <div className="mt-6 space-y-4 border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {t.stealth.modifiersTitle}
          </p>

          {/* Toggle 1: Auto-Hint ON/OFF */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {t.stealth.autoHint}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stealth.autoHintDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={boosts.autoHint}
              aria-label={t.stealth.autoHint}
              onClick={() =>
                onUpdateBoosts({ ...boosts, autoHint: !boosts.autoHint })
              }
              className={`font-mono-tabular inline-flex min-w-[58px] shrink-0 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                boosts.autoHint
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-black/[0.08] bg-slate-100 text-slate-600 dark:border-white/[0.1] dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {boosts.autoHint ? t.common.on : t.common.off}
            </button>
          </div>

          {/* Toggle 2: Streak Shield ON/OFF */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {t.stealth.streakShield}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stealth.streakShieldDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={boosts.streakShield}
              aria-label={t.stealth.streakShield}
              onClick={() =>
                onUpdateBoosts({ ...boosts, streakShield: !boosts.streakShield })
              }
              className={`font-mono-tabular inline-flex min-w-[58px] shrink-0 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                boosts.streakShield
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-black/[0.08] bg-slate-100 text-slate-600 dark:border-white/[0.1] dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {boosts.streakShield ? t.common.on : t.common.off}
            </button>
          </div>

          {/* Toggle 3: Point Multiplier OFF (1x) / 2x / 3x / 5x */}
          <div className="space-y-2">
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {t.stealth.pointMultiplier}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stealth.pointMultiplierDesc}
              </p>
            </div>
            <div
              className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              role="group"
              aria-label={t.stealth.pointMultiplier}
            >
              {([
                { value: 1, label: t.common.off },
                { value: 2, label: '2x' },
                { value: 3, label: '3x' },
                { value: 5, label: '5x' },
              ] as const).map((opt) => {
                const isSelected = boosts.pointMultiplier === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      onUpdateBoosts({ ...boosts, pointMultiplier: opt.value })
                    }
                    className={`font-mono-tabular rounded-md py-1.5 text-xs font-semibold ${
                      isSelected
                        ? opt.value === 1
                          ? 'bg-white text-slate-900 shadow-2xs dark:bg-[#111827] dark:text-slate-100'
                          : 'bg-indigo-600 text-white shadow-2xs'
                        : 'bg-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle 4: Live Online Alerts ON/OFF */}
          <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {t.stealth.liveAlerts}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.stealth.liveAlertsDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={boosts.liveOnlineAlerts}
              aria-label={t.stealth.liveAlerts}
              onClick={() => {
                const nextEnabled = !boosts.liveOnlineAlerts;
                onUpdateBoosts({ ...boosts, liveOnlineAlerts: nextEnabled });
                if (
                  nextEnabled &&
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'default'
                ) {
                  Notification.requestPermission().catch(() => {});
                }
              }}
              className={`font-mono-tabular inline-flex min-w-[58px] shrink-0 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                boosts.liveOnlineAlerts
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-black/[0.08] bg-slate-100 text-slate-600 dark:border-white/[0.1] dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {boosts.liveOnlineAlerts ? t.common.on : t.common.off}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
