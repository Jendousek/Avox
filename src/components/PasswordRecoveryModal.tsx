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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-recovery-title"
    >
      <div className="w-full max-w-md rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-6 text-[#111815] shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3 border-b border-[#e2e6e3] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#ede9fe] text-[#4c1d95]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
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
              className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-sm text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff]"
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
              className="mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-sm text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff]"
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
            className="btn-pill-forest h-11 w-full text-xs font-semibold uppercase tracking-[0.1em] disabled:opacity-50"
          >
            {saving ? t.auth.savingPassword : t.auth.saveNewPassword}
          </button>
        </form>
      </div>
    </div>
  );
};
