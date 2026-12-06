import React, { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';

interface PasswordRecoveryModalProps {
  open: boolean;
  onCompleteRecovery: (newPassword: string) => Promise<void>;
  onDismiss: () => void;
  t: Translations;
}

export const PasswordRecoveryModal: React.FC<PasswordRecoveryModalProps> = ({
  open,
  onCompleteRecovery,
  onDismiss,
  t,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onDismiss]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 6) {
      setError(t.auth.passwordMin);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t.auth.passwordMismatch);
      return;
    }

    setSaving(true);
    try {
      await onCompleteRecovery(newPassword);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.authFailed);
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
          aria-labelledby="password-recovery-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onDismiss();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="editorial-popup-panel max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 text-[#111815] sm:p-7"
          >
        <div className="flex items-start justify-between gap-3 border-b border-[#e2e6e3] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ede9fe] text-[#4c1d95]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="password-recovery-title"
                className="text-xl font-bold text-[#111815]"
              >
                {t.auth.recoveryTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.common.close}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#5f6b65]">
          {t.auth.recoverySubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="recovery-new-password"
              className="block text-xs font-semibold text-[#5f6b65]"
            >
              {t.auth.newPassword}
            </label>
            <input
              id="recovery-new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t.auth.passwordPlaceholder}
              className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              required
            />
          </div>

          <div>
            <label
              htmlFor="recovery-confirm-password"
              className="block text-xs font-semibold text-[#5f6b65]"
            >
              {t.auth.confirmPassword}
            </label>
            <input
              id="recovery-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t.auth.passwordPlaceholder}
              className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm"
              required
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-[#dc2626]/25 bg-[#fee2e2] px-3.5 py-2 text-xs font-medium text-[#dc2626]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="btn-pill-forest min-h-[44px] w-full text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
          >
            {saving ? t.auth.savingPassword : t.auth.saveNewPassword}
          </button>
        </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
