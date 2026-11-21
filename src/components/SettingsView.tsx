import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Sun,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { Classroom, Profile, UserPreferences } from '../types';
import { canAccessOwnerCenter, isOwnerEmail } from '../utils/roles';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  currentUser: Profile;
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
  onUpdateDisplayName: (newName: string) => Promise<void>;
  onUpdatePassword: (newPassword: string) => Promise<void>;
  onUpdateEmail: (newEmail: string) => Promise<{ confirmationRequired: boolean }>;
  onSignOut: () => Promise<void>;
  allProfiles: Profile[];
  allClasses: Classroom[];
  onSetUserRole: (userId: string, role: 'teacher' | 'student') => Promise<void>;
  onAdjustUserStats: (payload: {
    targetUserId: string;
    pointDelta: number;
    newStreak: number | null;
  }) => Promise<void>;
  onOwnerDeleteClass: (classId: string) => Promise<void>;
  t: Translations;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  preferences,
  onUpdatePreferences,
  onUpdateDisplayName,
  onUpdatePassword,
  onUpdateEmail,
  onSignOut,
  allProfiles,
  allClasses,
  onSetUserRole,
  onAdjustUserStats,
  onOwnerDeleteClass,
  t,
}) => {
  const isOwner = canAccessOwnerCenter(currentUser.email);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [pointDelta, setPointDelta] = useState('100');
  const [streakInput, setStreakInput] = useState('');

  // Account Profile Management state
  const [displayNameInput, setDisplayNameInput] = useState(currentUser.displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [emailInput, setEmailInput] = useState(currentUser.email);
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDisplayNameInput(currentUser.displayName);
    setEmailInput(currentUser.email);
  }, [currentUser.displayName, currentUser.email]);

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameFeedback(null);
    const trimmed = displayNameInput.trim();
    if (!trimmed) {
      setNameFeedback({ type: 'err', text: t.auth.displayNamePlaceholder });
      return;
    }
    setSavingName(true);
    try {
      await onUpdateDisplayName(trimmed);
      setNameFeedback({ type: 'ok', text: t.settings.nameUpdated });
    } catch (err) {
      setNameFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPasswordInput.length < 6) {
      setPasswordFeedback({ type: 'err', text: t.auth.passwordMin });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordFeedback({ type: 'err', text: t.auth.passwordMismatch });
      return;
    }
    setSavingPassword(true);
    try {
      await onUpdatePassword(newPasswordInput);
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setPasswordFeedback({ type: 'ok', text: t.settings.passwordUpdated });
    } catch (err) {
      setPasswordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailFeedback(null);
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setEmailFeedback({ type: 'err', text: t.auth.invalidEmail });
      return;
    }
    setSavingEmail(true);
    try {
      const { confirmationRequired } = await onUpdateEmail(trimmed);
      setEmailFeedback({
        type: 'ok',
        text: confirmationRequired ? t.settings.emailConfirmSent : t.settings.emailUpdated,
      });
    } catch (err) {
      setEmailFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleToggleTeacher = async (target: Profile) => {
    if (!isOwner || isOwnerEmail(target.email)) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const nextRole = target.role === 'teacher' ? 'student' : 'teacher';
    try {
      await onSetUserRole(target.id, nextRole);
      setStatusMsg(`${target.displayName}: ${nextRole}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleApplyOwnerAdjustment = async (target: Profile) => {
    if (!isOwner) return;
    const delta = Number.parseInt(pointDelta || '0', 10);
    const streakVal =
      streakInput.trim() === '' ? null : Number.parseInt(streakInput, 10);
    if (Number.isNaN(delta)) {
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onAdjustUserStats({
        targetUserId: target.id,
        pointDelta: delta,
        newStreak: streakVal,
      });
      setStatusMsg(`${target.displayName}: ${t.stealth.balanceUpdated}`);
      setEditingUserId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 pb-24 sm:px-6 md:pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {currentUser.displayName} · {currentUser.email}
        </p>
      </div>

      {/* Account Profile Management */}
      <section
        aria-labelledby="profile-management-heading"
        className="divide-y divide-black/[0.06] rounded-xl border border-black/[0.06] bg-white dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#111827]"
      >
        <div className="p-5">
          <h2
            id="profile-management-heading"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            {t.settings.profileSectionTitle}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.settings.profileSectionDesc}
          </p>
        </div>

        {/* Display Name */}
        <form onSubmit={handleSaveDisplayName} className="space-y-3 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="settings-display-name"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t.settings.displayNameLabel}</span>
              </label>
              <input
                id="settings-display-name"
                type="text"
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={savingName}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap"
            >
              {t.settings.updateNameBtn}
            </button>
          </div>
          {nameFeedback && (
            <p
              role={nameFeedback.type === 'err' ? 'alert' : 'status'}
              className={`text-xs font-medium ${
                nameFeedback.type === 'err'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {nameFeedback.text}
            </p>
          )}
        </form>

        {/* Change Password */}
        <form onSubmit={handleSavePassword} className="space-y-3 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-new-password"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t.settings.newPasswordLabel}</span>
              </label>
              <input
                id="settings-new-password"
                type="password"
                autoComplete="new-password"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="••••••"
                className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="settings-confirm-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {t.settings.confirmPasswordLabel}
              </label>
              <input
                id="settings-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="••••••"
                className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-h-[16px]">
              {passwordFeedback && (
                <p
                  role={passwordFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`text-xs font-medium ${
                    passwordFeedback.type === 'err'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {passwordFeedback.text}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t.settings.updatePasswordBtn}
            </button>
          </div>
        </form>

        {/* Change Email */}
        <form onSubmit={handleSaveEmail} className="space-y-3 p-5">
          {isOwner && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{t.settings.ownerEmailWarning}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="settings-email"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t.settings.emailLabel}</span>
              </label>
              <input
                id="settings-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-black/[0.08] bg-slate-50/50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={savingEmail}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-black/[0.08] bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {t.settings.updateEmailBtn}
            </button>
          </div>
          {emailFeedback && (
            <p
              role={emailFeedback.type === 'err' ? 'alert' : 'status'}
              className={`text-xs font-medium ${
                emailFeedback.type === 'err'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {emailFeedback.text}
            </p>
          )}
        </form>
      </section>

      <section className="divide-y divide-black/[0.06] rounded-xl border border-black/[0.06] bg-white dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#111827]">
        {/* Language Switcher (CZ / EN) */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.language}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.languageDesc}
            </p>
          </div>
          <div
            className="flex items-center rounded-lg border border-black/[0.08] bg-slate-50 p-0.5 dark:border-white/[0.1] dark:bg-slate-900"
            role="group"
            aria-label={t.settings.language}
          >
            <button
              type="button"
              onClick={() => onUpdatePreferences({ ...preferences, language: 'cs' })}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                preferences.language === 'cs'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Čeština (CZ)
            </button>
            <button
              type="button"
              onClick={() => onUpdatePreferences({ ...preferences, language: 'en' })}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                preferences.language === 'en'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        {/* Appearance */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.appearance}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.appearanceDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                theme: preferences.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-black/[0.08] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {preferences.theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.settings.lightMode}</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.settings.darkMode}</span>
              </>
            )}
          </button>
        </div>

        {/* Audio Feedback */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.audioFeedback}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.audioFeedbackDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                soundEnabled: !preferences.soundEnabled,
              })
            }
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-black/[0.08] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{preferences.soundEnabled ? t.settings.enabled : t.settings.muted}</span>
          </button>
        </div>

        {/* Smart Translate Accents */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.smartAccents}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.smartAccentsDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                diacriticsLenient: !preferences.diacriticsLenient,
              })
            }
            className="inline-flex min-h-[40px] items-center rounded-lg border border-black/[0.08] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100 whitespace-nowrap"
          >
            {preferences.diacriticsLenient ? t.practice.lenient : t.practice.strict}
          </button>
        </div>

        {/* Install PWA */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.installApp}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.installAppDesc}
            </p>
          </div>
          <PWAInstallButton variant="card" t={t} />
        </div>

        {/* Sign Out */}
        <div className="flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.settings.accountSession}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.settings.accountSessionDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-500/20 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.settings.signOut}</span>
          </button>
        </div>
      </section>

      {/* OWNER-ONLY CONTROL CENTER (Strictly never rendered for Students or Teachers) */}
      {isOwner && (
        <section
          aria-labelledby="owner-control-heading"
          className="space-y-6 rounded-xl border border-black/[0.08] bg-white p-6 dark:border-white/[0.1] dark:bg-[#111827]"
        >
          <div>
            <h2
              id="owner-control-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {t.settings.controlCenterTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {t.settings.controlCenterDesc}
            </p>
          </div>

          {statusMsg && (
            <p role="status" className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.settings.registeredUsers(allProfiles.length)}
            </h3>
            <ul className="mt-3 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {allProfiles.map((u) => {
                const targetIsOwner = isOwnerEmail(u.email);
                const isEditing = editingUserId === u.id;
                return (
                  <li key={u.id} className="py-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {u.displayName}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {u.email} ·{' '}
                          <span className="font-mono-tabular">{u.lexiPoints}</span> {t.common.pts} ·{' '}
                          <span className="font-mono-tabular">{u.dailyStreak}{t.common.daysShort}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!targetIsOwner && (
                          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-black/[0.08] px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-white/[0.1] dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={u.role === 'teacher'}
                              onChange={() => handleToggleTeacher(u)}
                              className="h-3.5 w-3.5 accent-indigo-600"
                            />
                            <span>{t.settings.teacherRole}</span>
                          </label>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingUserId(null);
                            } else {
                              setEditingUserId(u.id);
                              setStreakInput(String(u.dailyStreak));
                            }
                          }}
                          className="rounded-lg border border-black/[0.08] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {isEditing ? t.common.cancel : t.settings.adjustStats}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-black/[0.06] bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-slate-900/60">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500">
                            {t.settings.pointDelta}
                          </label>
                          <input
                            type="number"
                            value={pointDelta}
                            onChange={(e) => setPointDelta(e.target.value)}
                            className="font-mono-tabular mt-1 w-28 rounded-md border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs dark:border-white/[0.1] dark:bg-[#111827]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500">
                            {t.settings.setStreak}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={streakInput}
                            onChange={(e) => setStreakInput(e.target.value)}
                            className="font-mono-tabular mt-1 w-24 rounded-md border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs dark:border-white/[0.1] dark:bg-[#111827]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyOwnerAdjustment(u)}
                          className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600"
                        >
                          {t.common.save}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-black/[0.06] pt-5 dark:border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.settings.allClassrooms(allClasses.length)}
            </h3>
            <ul className="mt-3 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {allClasses.map((cls) => (
                <li
                  key={cls.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {cls.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.settings.codeLabel}{' '}
                      <span className="font-mono-tabular">{cls.joinCode}</span> ·{' '}
                      {t.settings.instructor}: {cls.teacherName ?? cls.teacherId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOwnerDeleteClass(cls.id)}
                    aria-label={`Delete ${cls.name}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};
