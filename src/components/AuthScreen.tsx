import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Moon, Sun, X } from 'lucide-react';
import { motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage } from '../types';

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
  theme,
  language,
  onToggleTheme,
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

  const authCard = (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-black/[0.08] bg-white p-6 shadow-xl sm:p-8 dark:border-white/[0.1] dark:bg-[#111827]">
      {modalMode && (
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0f2f63] text-white">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.common.appName}
            </span>
          </div>
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label={t.common.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {pendingJoinCode && (
        <div className="mb-5 rounded-lg border border-indigo-500/20 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
          {t.auth.inviteDetected}{' '}
          <span className="font-mono-tabular font-semibold">{pendingJoinCode}</span>.
        </div>
      )}

              {forgotMode ? (
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError(null);
                      setResetSuccess(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.auth.backToSignIn}</span>
                  </button>

                  <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {t.auth.resetTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t.auth.resetSubtitle}
                  </p>

                  <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="reset-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
                        className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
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

                    {resetSuccess && (
                      <p
                        role="status"
                        className="rounded-lg border border-emerald-500/20 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        {resetSuccess}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <span>{loading ? t.auth.sendingReset : t.auth.sendResetLink}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800/70">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setError(null);
                      }}
                      className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        mode === 'signin'
                          ? 'bg-white text-slate-900 dark:bg-[#111827] dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {t.auth.signIn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setError(null);
                      }}
                      className={`flex-1 rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        mode === 'signup'
                          ? 'bg-white text-slate-900 dark:bg-[#111827] dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {t.auth.createAccount}
                    </button>
                  </div>

                  <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                    {mode === 'signup' && (
                      <div>
                        <label
                          htmlFor="auth-display-name"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          {t.auth.displayName}
                        </label>
                        <input
                          id="auth-display-name"
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder={t.auth.displayNamePlaceholder}
                          className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
                        className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                        required
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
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
                        className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-white/[0.1] dark:bg-slate-900/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
                        required
                      />
                      {mode === 'signin' && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setForgotMode(true);
                              setError(null);
                              setResetSuccess(null);
                            }}
                            className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
                          >
                            {t.auth.forgotPassword}
                          </button>
                        </div>
                      )}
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
                      disabled={loading}
                      className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-500"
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
                </>
              )}

              {!isRemoteSupabase && !forgotMode && (
                <div className="mt-6 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.auth.previewAccounts}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickFill('alex.chen@student.edu', 'student2026')}
                      className="rounded-md border border-black/[0.08] px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {t.auth.studentDemo}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickFill('clara.morales@lexiflow.edu', 'teacher2026')}
                      className="rounded-md border border-black/[0.08] px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-slate-800"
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
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 flex flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-indigo-600">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-lg font-bold tracking-tight">{t.common.appName}</span>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center rounded-lg border border-black/[0.06] bg-white p-0.5 dark:border-white/[0.08] dark:bg-[#111827]"
            role="group"
            aria-label={t.settings.language}
          >
            <button
              type="button"
              onClick={() => onChangeLanguage('cs')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                language === 'cs'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              CZ
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                language === 'en'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.nav.switchToLight : t.nav.switchToDark}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-black/[0.06] bg-white text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#111827] dark:text-slate-300 dark:hover:text-white"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-6 py-8">
        <div className="grid w-full grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-5xl leading-[1.12]">
              {t.auth.heroTitle}
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-slate-600 dark:text-slate-400">
              {t.auth.heroSubtitle}
            </p>
            <div className="grid grid-cols-3 gap-6 border-t border-black/[0.06] pt-6 dark:border-white/[0.08]">
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  8
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.auth.statModes}
                </p>
              </div>
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  7d
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.auth.statFreeze}
                </p>
              </div>
              <div>
                <p className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  PWA
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.auth.statPwa}
                </p>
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
