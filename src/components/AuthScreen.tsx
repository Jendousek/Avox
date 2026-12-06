import React, { useId, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';
import { AvoxLogo } from './AvoxLogo';
import {
  ACCORDION_TRANSITION,
  CONTENT_SLIDE_TRANSITION,
  SlidingPill,
} from './SlidingControls';

interface AuthScreenProps {
  theme: 'light' | 'dark';
  language: AppLanguage;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string, displayName: string) => Promise<void>;
  onRequestPasswordReset: (email: string) => Promise<void>;
  pendingJoinCode: string | null;
  isRemoteSupabase: boolean;
  t: Translations;
  modalMode?: boolean;
  onCloseModal?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  language,
  onChangeLanguage,
  onSignIn,
  onSignUp,
  onRequestPasswordReset,
  pendingJoinCode,
  isRemoteSupabase,
  t,
  modalMode = false,
  onCloseModal,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [forgotMode, setForgotMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const authModeGroupId = useId();
  const authLangGroupId = useId();

  const isCs = language === 'cs';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResetSuccess(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError(t.auth.invalidEmail);
      return;
    }

    if (forgotMode) {
      setLoading(true);
      try {
        await onRequestPasswordReset(trimmedEmail);
        setResetSuccess(t.auth.resetEmailSent);
      } catch (err) {
        setError(err instanceof Error ? err.message : t.auth.authFailed);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(t.auth.passwordMin);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        await onSignIn(trimmedEmail, password);
      } else {
        await onSignUp(trimmedEmail, password, displayName.trim());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.authFailed);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (presetEmail: string, presetPass: string) => {
    setForgotMode(false);
    setMode('signin');
    setEmail(presetEmail);
    setPassword(presetPass);
    setError(null);
    setResetSuccess(null);
  };

  const inputClass =
    'mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-4 py-3 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm';

  const authCard = (
    <div
      className={`mx-auto w-full max-w-[440px] rounded-[1.5rem] border border-[#e2e6e3] bg-[#ffffff] p-5 text-[#111815] shadow-2xl shadow-[#0e3b2c]/15 sm:p-8 ${
        modalMode ? 'max-h-[90dvh] overflow-y-auto' : ''
      }`}
    >
      {modalMode && (
        <div className="mb-5 flex items-center justify-between border-b border-[#e2e6e3] pb-4">
          <div className="flex items-center gap-2.5">
            <AvoxLogo variant="dark" className="h-7 w-7" />
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#0e3b2c]">
              {t.common.appName}
            </span>
          </div>
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label={t.common.close}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff] active:scale-[0.98]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {pendingJoinCode && (
        <div className="mb-5 rounded-2xl border border-[#15803d]/25 bg-[#dcfce7] px-4 py-3 text-xs font-medium text-[#0e3b2c]">
          {t.auth.inviteDetected}{' '}
          <span className="tabular-nums font-bold text-[#15803d]">
            {pendingJoinCode}
          </span>
          .
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {forgotMode ? (
          <motion.div
            key="auth-forgot"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={CONTENT_SLIDE_TRANSITION}
          >
            <button
              type="button"
              onClick={() => {
                setForgotMode(false);
                setError(null);
                setResetSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5f6b65] transition-colors hover:text-[#0e3b2c]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.auth.backToSignIn}</span>
            </button>

            <h2 className="mt-5 text-2xl font-bold tracking-tight text-[#111815]">
              {t.auth.resetTitle}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5f6b65]">
              {t.auth.resetSubtitle}
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#5f6b65]"
                >
                  {t.auth.emailAddress}
                </label>
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  className={inputClass}
                  required
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#dc2626]/25 bg-[#fee2e2] px-4 py-2.5 text-xs font-medium text-[#dc2626]"
                >
                  {error}
                </p>
              )}

              {resetSuccess && (
                <p
                  role="status"
                  className="rounded-2xl border border-[#15803d]/25 bg-[#dcfce7] px-4 py-2.5 text-xs font-medium text-[#15803d]"
                >
                  {resetSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-pill-forest inline-flex h-12 w-full items-center justify-center gap-2 px-6 text-sm font-semibold disabled:opacity-50"
              >
                <span>{loading ? t.auth.sendingReset : t.auth.sendResetLink}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="auth-main"
            initial={{ opacity: 0, x: -14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={CONTENT_SLIDE_TRANSITION}
          >
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-[#111815] sm:text-3xl">
                {isCs ? 'Vstup do třídy' : 'Enter Classroom'}
              </h2>
              <p className="mt-1 text-sm text-[#5f6b65]">
                {mode === 'signin'
                  ? isCs
                    ? 'Přihlas se ke svému účtu a pokračuj v sérii.'
                    : 'Sign in to continue your vocabulary streak.'
                  : isCs
                    ? 'Vytvoř si účet a připoj se do třídy.'
                    : 'Create an account to join your classroom.'}
              </p>
            </div>

            <LayoutGroup id={authModeGroupId}>
              <div
                role="tablist"
                aria-label={isCs ? 'Typ přihlášení' : 'Authentication mode'}
                className="flex items-center gap-1.5 rounded-full bg-[#f5f6f4] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className={`relative min-h-[44px] flex-1 overflow-hidden rounded-full py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'signin'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {mode === 'signin' && (
                    <SlidingPill
                      layoutId={`${authModeGroupId}-pill`}
                      className="rounded-full bg-[#0e3b2c]"
                    />
                  )}
                  <span className="relative z-10">{t.auth.signIn}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`relative min-h-[44px] flex-1 overflow-hidden rounded-full py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {mode === 'signup' && (
                    <SlidingPill
                      layoutId={`${authModeGroupId}-pill`}
                      className="rounded-full bg-[#0e3b2c]"
                    />
                  )}
                  <span className="relative z-10">{t.auth.createAccount}</span>
                </button>
              </div>
            </LayoutGroup>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <AnimatePresence initial={false}>
                {mode === 'signup' && (
                  <motion.div
                    key="auth-displayname-row"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={ACCORDION_TRANSITION}
                    className="overflow-hidden"
                  >
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#5f6b65]"
                    >
                      {t.auth.displayName}
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t.auth.displayNamePlaceholder}
                      className={inputClass}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#5f6b65]"
                >
                  {t.auth.emailAddress}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.auth.emailPlaceholder}
                  className={inputClass}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#5f6b65]"
                >
                  {t.auth.password}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.auth.passwordPlaceholder}
                  className={inputClass}
                  required
                />
                <AnimatePresence initial={false}>
                  {mode === 'signin' && (
                    <motion.div
                      key="auth-forgot-row"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={ACCORDION_TRANSITION}
                      className="mt-1 flex justify-end overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setError(null);
                          setResetSuccess(null);
                        }}
                        className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-[#7c3aed] transition-colors hover:text-[#4c1d95]"
                      >
                        {t.auth.forgotPassword}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-2xl border border-[#dc2626]/25 bg-[#fee2e2] px-4 py-2.5 text-xs font-medium text-[#dc2626]"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="btn-pill-forest mt-2 inline-flex h-12 w-full items-center justify-center gap-2 px-6 text-sm font-semibold disabled:opacity-50"
              >
                <span>
                  {loading
                    ? t.auth.authenticating
                    : mode === 'signin'
                      ? t.auth.signIn
                      : t.auth.createAccount}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {!isRemoteSupabase && !forgotMode && (
        <div className="mt-6 border-t border-[#e2e6e3] pt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5f6b65]">
            {t.auth.previewAccounts}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleQuickFill('alex.chen@student.edu', 'student2026')}
              className="btn-pill-violet min-h-[44px] px-4 py-2 text-xs whitespace-nowrap"
            >
              {t.auth.studentDemo}
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('clara.morales@lexiflow.edu', 'teacher2026')}
              className="btn-pill-outline min-h-[44px] px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              {t.auth.teacherDemo}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (modalMode) {
    return authCard;
  }

  return (
    <div className="editorial-stage pb-safe-lg flex min-h-[100dvh] flex-col p-2 sm:p-3">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-[#e2e6e3] px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <AvoxLogo variant="dark" className="h-7 w-7" />
          <span className="text-sm font-bold uppercase tracking-[0.18em] text-[#0e3b2c]">
            {t.common.appName}
          </span>
        </div>

        <LayoutGroup id={authLangGroupId}>
          <div
            className="flex items-center gap-1 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] p-0.5"
            role="group"
            aria-label={t.settings.language}
          >
            <button
              type="button"
              onClick={() => onChangeLanguage('cs')}
              aria-pressed={language === 'cs'}
              className={`relative min-h-[40px] min-w-[44px] overflow-hidden rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                language === 'cs'
                  ? 'text-[#ffffff]'
                  : 'text-[#5f6b65] hover:text-[#111815]'
              }`}
            >
              {language === 'cs' && (
                <SlidingPill
                  layoutId={`${authLangGroupId}-pill`}
                  className="rounded-full bg-[#0e3b2c]"
                />
              )}
              <span className="relative z-10">CZ</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              aria-pressed={language === 'en'}
              className={`relative min-h-[40px] min-w-[44px] overflow-hidden rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                language === 'en'
                  ? 'text-[#ffffff]'
                  : 'text-[#5f6b65] hover:text-[#111815]'
              }`}
            >
              {language === 'en' && (
                <SlidingPill
                  layoutId={`${authLangGroupId}-pill`}
                  className="rounded-full bg-[#0e3b2c]"
                />
              )}
              <span className="relative z-10">EN</span>
            </button>
          </div>
        </LayoutGroup>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <h1 className="text-4xl font-bold leading-[1.06] tracking-tight text-[#111815] sm:text-6xl">
              {t.auth.heroTitle}
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-[#5f6b65]">
              {t.auth.heroSubtitle}
            </p>
            <div className="grid grid-cols-3 gap-6 border-t border-[#e2e6e3] pt-6">
              <div>
                <p className="tabular-nums text-2xl font-bold text-[#0e3b2c]">8</p>
                <p className="mt-1 text-xs text-[#5f6b65]">{t.auth.statModes}</p>
              </div>
              <div>
                <p className="tabular-nums text-2xl font-bold text-[#7c3aed]">3×</p>
                <p className="mt-1 text-xs text-[#5f6b65]">{t.auth.statFreeze}</p>
              </div>
              <div>
                <p className="tabular-nums text-2xl font-bold text-[#15803d]">PWA</p>
                <p className="mt-1 text-xs text-[#5f6b65]">{t.auth.statPwa}</p>
              </div>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:col-span-6 lg:pl-8"
          >
            {authCard}
          </motion.div>
        </div>
      </main>
    </div>
  );
};
