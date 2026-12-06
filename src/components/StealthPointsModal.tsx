import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { Classroom, OwnerStealthBoosts, Profile } from '../types';
import { SlidingPill, SlidingSwitchTrack } from './SlidingControls';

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
  const multiplierGroupId = useId();

  useEffect(() => {
    if (open) {
      setStreakStr(String(user.dailyStreak));
      if (!selectedClassId && classes[0]?.id) {
        setSelectedClassId(classes[0].id);
      }
      setFeedback(null);
    }
  }, [open, user.dailyStreak, classes, selectedClassId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="points-breakdown-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="editorial-popup-panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-[#111815] sm:p-7"
          >
        <div className="flex items-start justify-between gap-4 border-b border-[#e2e6e3] pb-4">
          <div className="min-w-0">
            <h2
              id="points-breakdown-title"
              className="text-xl font-bold text-[#111815]"
            >
              {t.stealth.title}
            </h2>
            <p className="mt-1 text-xs text-[#5f6b65]">
              {t.stealth.currentTotal}:{' '}
              <span className="tabular-nums font-bold text-[#15803d]">
                {user.lexiPoints}
              </span>{' '}
              {t.common.pts} · {t.stealth.weekly}:{' '}
              <span className="tabular-nums font-bold text-[#111815]">
                {user.weeklyPoints}
              </span>{' '}
              {t.common.pts}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleApply} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
            <div>
              <label
                htmlFor="stealth-point-delta"
                className="block text-xs font-semibold text-[#5f6b65]"
              >
                {t.stealth.pointDeltaLabel}
              </label>
              <input
                id="stealth-point-delta"
                type="number"
                value={pointDeltaStr}
                onChange={(e) => setPointDeltaStr(e.target.value)}
                className="tabular-nums mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="stealth-streak-val"
                className="block text-xs font-semibold text-[#5f6b65]"
              >
                {t.stealth.dailyStreakLabel}
              </label>
              <input
                id="stealth-streak-val"
                type="number"
                min={0}
                value={streakStr}
                onChange={(e) => setStreakStr(e.target.value)}
                className="tabular-nums mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              />
            </div>
          </div>

          {classes.length > 0 && (
            <div>
              <label
                htmlFor="stealth-class-select"
                className="block text-xs font-semibold text-[#5f6b65]"
              >
                {t.stealth.syncToClass}
              </label>
              <select
                id="stealth-class-select"
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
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
            className="btn-pill-forest min-h-[44px] w-full text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
          >
            {saving ? t.stealth.applying : t.stealth.applyUpdate}
          </button>

          {feedback && (
            <p className="rounded-xl bg-[#dcfce7] px-3 py-2 text-xs font-semibold text-[#15803d]">
              {feedback}
            </p>
          )}
        </form>

        <div className="mt-6 space-y-4 border-t border-[#e2e6e3] pt-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5f6b65]">
            {t.stealth.modifiersTitle}
          </p>

          {/* Toggle 1: Auto-Hint ON/OFF */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111815]">
                {t.stealth.autoHint}
              </p>
              <p className="text-xs text-[#5f6b65]">{t.stealth.autoHintDesc}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={boosts.autoHint}
              aria-label={t.stealth.autoHint}
              onClick={() =>
                onUpdateBoosts({ ...boosts, autoHint: !boosts.autoHint })
              }
              className={`tabular-nums inline-flex min-h-[44px] min-w-[84px] shrink-0 items-center justify-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                boosts.autoHint
                  ? 'bg-[#15803d] text-[#ffffff]'
                  : 'border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] hover:border-[#0e3b2c]'
              }`}
            >
              <SlidingSwitchTrack
                checked={boosts.autoHint}
                trackOnClassName="bg-[#ffffff]/30"
                trackOffClassName="bg-[#e2e6e3]"
              />
              <span>{boosts.autoHint ? t.common.on : t.common.off}</span>
            </button>
          </div>

          {/* Toggle 2: Streak Shield ON/OFF */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111815]">
                {t.stealth.streakShield}
              </p>
              <p className="text-xs text-[#5f6b65]">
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
              className={`tabular-nums inline-flex min-h-[44px] min-w-[84px] shrink-0 items-center justify-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                boosts.streakShield
                  ? 'bg-[#7c3aed] text-[#ffffff]'
                  : 'border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] hover:border-[#0e3b2c]'
              }`}
            >
              <SlidingSwitchTrack
                checked={boosts.streakShield}
                trackOnClassName="bg-[#ffffff]/30"
                trackOffClassName="bg-[#e2e6e3]"
              />
              <span>{boosts.streakShield ? t.common.on : t.common.off}</span>
            </button>
          </div>

          {/* Toggle 3: Point Multiplier OFF (1x) / 2x / 3x / 5x */}
          <div className="space-y-2">
            <div>
              <p className="text-sm font-semibold text-[#111815]">
                {t.stealth.pointMultiplier}
              </p>
              <p className="text-xs text-[#5f6b65]">
                {t.stealth.pointMultiplierDesc}
              </p>
            </div>
            <LayoutGroup id={multiplierGroupId}>
              <div
                className="grid grid-cols-4 gap-1.5 rounded-full bg-[#f5f6f4] p-1"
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
                      className={`relative tabular-nums min-h-[40px] overflow-hidden rounded-full py-1.5 text-xs font-bold transition-colors ${
                        isSelected
                          ? 'text-[#ffffff]'
                          : 'text-[#5f6b65] hover:text-[#111815]'
                      }`}
                    >
                      {isSelected && (
                        <SlidingPill
                          layoutId={`${multiplierGroupId}-pill`}
                          activeColor={opt.value === 1 ? '#0e3b2c' : '#7c3aed'}
                          className="rounded-full"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>

          {/* Toggle 4: Live Online Alerts ON/OFF */}
          <div className="flex items-center justify-between gap-3 border-t border-[#e2e6e3] pt-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111815]">
                {t.stealth.liveAlerts}
              </p>
              <p className="text-xs text-[#5f6b65]">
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
              className={`tabular-nums inline-flex min-h-[44px] min-w-[84px] shrink-0 items-center justify-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                boosts.liveOnlineAlerts
                  ? 'bg-[#15803d] text-[#ffffff]'
                  : 'border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] hover:border-[#0e3b2c]'
              }`}
            >
              <SlidingSwitchTrack
                checked={boosts.liveOnlineAlerts}
                trackOnClassName="bg-[#ffffff]/30"
                trackOffClassName="bg-[#e2e6e3]"
              />
              <span>{boosts.liveOnlineAlerts ? t.common.on : t.common.off}</span>
            </button>
          </div>
          </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
