import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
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

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-recovery-title"
    >
      <div className="w-full max-w-md rounded-xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.1] dark:bg-[#111827]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="password-recovery-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                {t.auth.recoveryTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.common.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t.auth.recoverySubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <label
              htmlFor="recovery-new-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
              className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              required
            />
          </div>

          <div>
            <label
              htmlFor="recovery-confirm-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
              className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              required
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/20 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {saving ? t.auth.savingPassword : t.auth.saveNewPassword}
          </button>
        </form>
      </div>
    </div>
  );
};
