import React, { useEffect, useId, useState } from 'react';
import {
  AlertTriangle,
  KeyRound,
  LogOut,
  Mail,
  Trash2,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { Classroom, Profile, UserPreferences } from '../types';
import {
  canAccessOwnerCenter,
  canDeleteUsersGlobally,
  isOwnerEmail,
} from '../utils/roles';
import { PWAInstallButton } from './PWAInstallButton';
import {
  ACCORDION_TRANSITION,
  CONTENT_SLIDE_TRANSITION,
  SlidingPill,
  SlidingSwitchTrack,
} from './SlidingControls';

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
  onDeleteUserGlobally?: (targetUserId: string) => Promise<void>;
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
  onDeleteUserGlobally,
  t,
}) => {
  const isOwner = canAccessOwnerCenter(currentUser.email);
  const canGlobalDelete = canDeleteUsersGlobally(currentUser.email);
  const langGroupId = useId();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [pendingDeleteUserId, setPendingDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [pointDelta, setPointDelta] = useState('100');
  const [streakInput, setStreakInput] = useState('');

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

  const handleConfirmDeleteUserGlobally = async (target: Profile) => {
    if (!canGlobalDelete || !onDeleteUserGlobally) return;
    if (isOwnerEmail(target.email) || target.id === currentUser.id) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setDeletingUserId(target.id);
    try {
      await onDeleteUserGlobally(target.id);
      setPendingDeleteUserId(null);
      setStatusMsg(`${target.displayName}: ${t.settings.userDeletedSuccess}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error');
    } finally {
      setDeletingUserId(null);
    }
  };

  const inputClass =
    'mt-1.5 w-full rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-2.5 text-base text-[#111815] placeholder:text-[#5f6b65]/60 outline-none transition-colors focus:border-[#7c3aed] focus:bg-[#ffffff] md:text-sm';

  return (
    <div className="pb-mobile-nav mx-auto max-w-[960px] space-y-6 px-3.5 py-5 text-[#111815] sm:space-y-8 sm:px-8 sm:py-10">
      <div className="border-b border-[#e2e6e3] pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7c3aed]">
          {t.nav.settings}
        </p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[#111815] sm:text-5xl">
          {t.settings.title}
        </h1>
        <p className="mt-2 break-words text-sm text-[#5f6b65]">
          {currentUser.displayName} · {currentUser.email}
        </p>
      </div>

      {/* Account Profile Management */}
      <section
        aria-labelledby="profile-management-heading"
        className="editorial-card divide-y divide-[#e2e6e3]"
      >
        <div className="p-4 sm:p-6">
          <h2
            id="profile-management-heading"
            className="text-xl font-bold text-[#111815]"
          >
            {t.settings.profileSectionTitle}
          </h2>
          <p className="mt-1 text-xs text-[#5f6b65]">
            {t.settings.profileSectionDesc}
          </p>
        </div>

        {/* Display Name */}
        <form onSubmit={handleSaveDisplayName} className="space-y-3 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="settings-display-name"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#5f6b65]"
              >
                <User className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
                <span>{t.settings.displayNameLabel}</span>
              </label>
              <input
                id="settings-display-name"
                type="text"
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={savingName}
              className="btn-pill-forest min-h-[44px] px-5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {t.settings.updateNameBtn}
            </button>
          </div>
          {nameFeedback && (
            <p
              role={nameFeedback.type === 'err' ? 'alert' : 'status'}
              className={`text-xs font-semibold ${
                nameFeedback.type === 'err' ? 'text-[#dc2626]' : 'text-[#15803d]'
              }`}
            >
              {nameFeedback.text}
            </p>
          )}
        </form>

        {/* Change Password */}
        <form onSubmit={handleSavePassword} className="space-y-3 p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-new-password"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#5f6b65]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#7c3aed]" aria-hidden="true" />
                <span>{t.settings.newPasswordLabel}</span>
              </label>
              <input
                id="settings-new-password"
                type="password"
                autoComplete="new-password"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="••••••"
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="settings-confirm-password"
                className="block text-xs font-semibold text-[#5f6b65]"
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
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-h-[16px]">
              {passwordFeedback && (
                <p
                  role={passwordFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`text-xs font-semibold ${
                    passwordFeedback.type === 'err' ? 'text-[#dc2626]' : 'text-[#15803d]'
                  }`}
                >
                  {passwordFeedback.text}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="btn-pill-forest min-h-[44px] w-full px-5 text-xs font-semibold whitespace-nowrap disabled:opacity-50 sm:w-auto"
            >
              {t.settings.updatePasswordBtn}
            </button>
          </div>
        </form>

        {/* Change Email */}
        <form onSubmit={handleSaveEmail} className="space-y-3 p-4 sm:p-6">
          {isOwner && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#7c3aed]/25 bg-[#ede9fe] px-4 py-3 text-xs font-medium text-[#4c1d95]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#7c3aed]" aria-hidden="true" />
              <span>{t.settings.ownerEmailWarning}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="settings-email"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#5f6b65]"
              >
                <Mail className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
                <span>{t.settings.emailLabel}</span>
              </label>
              <input
                id="settings-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className={inputClass}
              />
            </div>
            <button
              type="submit"
              disabled={savingEmail}
              className="btn-pill-forest min-h-[44px] px-5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {t.settings.updateEmailBtn}
            </button>
          </div>
          {emailFeedback && (
            <p
              role={emailFeedback.type === 'err' ? 'alert' : 'status'}
              className={`text-xs font-semibold ${
                emailFeedback.type === 'err' ? 'text-[#dc2626]' : 'text-[#15803d]'
              }`}
            >
              {emailFeedback.text}
            </p>
          )}
        </form>
      </section>

      {/* Preferences & Session */}
      <section className="editorial-card divide-y divide-[#e2e6e3]">
        {/* Language Switcher (CZ / EN) */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:flex-nowrap sm:p-6">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#111815]">
              {t.settings.language}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.languageDesc}
            </p>
          </div>
          <LayoutGroup id={langGroupId}>
            <div
              className="flex shrink-0 items-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] p-1"
              role="group"
              aria-label={t.settings.language}
            >
              <button
                type="button"
                onClick={() => onUpdatePreferences({ ...preferences, language: 'cs' })}
                aria-pressed={preferences.language === 'cs'}
                className={`relative min-h-[44px] overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-[36px] ${
                  preferences.language === 'cs'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {preferences.language === 'cs' && (
                  <SlidingPill
                    layoutId={`${langGroupId}-pill`}
                    className="rounded-full bg-[#0e3b2c]"
                  />
                )}
                <span className="relative z-10">Čeština (CZ)</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePreferences({ ...preferences, language: 'en' })}
                aria-pressed={preferences.language === 'en'}
                className={`relative min-h-[44px] overflow-hidden rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-[36px] ${
                  preferences.language === 'en'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {preferences.language === 'en' && (
                  <SlidingPill
                    layoutId={`${langGroupId}-pill`}
                    className="rounded-full bg-[#0e3b2c]"
                  />
                )}
                <span className="relative z-10">English (EN)</span>
              </button>
            </div>
          </LayoutGroup>
        </div>

        {/* Audio Feedback */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:flex-nowrap sm:p-6">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#111815]">
              {t.settings.audioFeedback}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.audioFeedbackDesc}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.soundEnabled}
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                soundEnabled: !preferences.soundEnabled,
              })
            }
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap transition-colors ${
              preferences.soundEnabled
                ? 'bg-[#dcfce7] text-[#0e3b2c]'
                : 'border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65]'
            }`}
          >
            <SlidingSwitchTrack checked={preferences.soundEnabled} />
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{preferences.soundEnabled ? t.settings.enabled : t.settings.muted}</span>
          </button>
        </div>

        {/* Smart Translate Accents */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:flex-nowrap sm:p-6">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#111815]">
              {t.settings.smartAccents}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.smartAccentsDesc}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.diacriticsLenient}
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                diacriticsLenient: !preferences.diacriticsLenient,
              })
            }
            className="btn-pill-violet inline-flex min-h-[44px] shrink-0 items-center gap-2.5 px-4 text-xs whitespace-nowrap"
          >
            <SlidingSwitchTrack
              checked={preferences.diacriticsLenient}
              trackOnClassName="bg-[#bef264]"
              trackOffClassName="bg-white/25"
              knobClassName="bg-[#0e3b2c]"
            />
            <span>{preferences.diacriticsLenient ? t.practice.lenient : t.practice.strict}</span>
          </button>
        </div>

        {/* Install PWA */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:flex-nowrap sm:p-6">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#111815]">
              {t.settings.installApp}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.installAppDesc}
            </p>
          </div>
          <PWAInstallButton variant="card" t={t} />
        </div>

        {/* Sign Out */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:flex-nowrap sm:p-6">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#111815]">
              {t.settings.accountSession}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.accountSessionDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border border-[#dc2626]/30 bg-[#fee2e2] px-4 py-2 text-xs font-bold text-[#dc2626] transition-colors hover:bg-[#dc2626] hover:text-[#ffffff] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.settings.signOut}</span>
          </button>
        </div>
      </section>

      {/* OWNER-ONLY CONTROL CENTER */}
      {isOwner && (
        <section
          aria-labelledby="owner-control-heading"
          className="editorial-card space-y-6 p-4 sm:p-7"
        >
          <div className="border-b border-[#e2e6e3] pb-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#7c3aed]">
              Owner Center
            </p>
            <h2
              id="owner-control-heading"
              className="mt-1 text-2xl font-bold text-[#111815]"
            >
              {t.settings.controlCenterTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6b65]">
              {t.settings.controlCenterDesc}
            </p>
          </div>

          {statusMsg && (
            <p role="status" className="text-xs font-semibold text-[#15803d]">
              {statusMsg}
            </p>
          )}
          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-[#dc2626]">
              {errorMsg}
            </p>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#5f6b65]">
              {t.settings.registeredUsers(allProfiles.length)}
            </h3>
            <ul className="mt-3 divide-y divide-[#e2e6e3]">
              {allProfiles.map((u) => {
                const targetIsOwner = isOwnerEmail(u.email);
                const isEditing = editingUserId === u.id;
                return (
                  <li key={u.id} className="py-3.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#111815]">
                          {u.displayName}
                        </p>
                        <p className="truncate text-xs text-[#5f6b65]">
                          {u.email} ·{' '}
                          <span className="tabular-nums font-bold text-[#0e3b2c]">
                            {u.lexiPoints}
                          </span>{' '}
                          {t.common.pts} ·{' '}
                          <span className="tabular-nums">
                            {u.dailyStreak}
                            {t.common.daysShort}
                          </span>
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {!targetIsOwner && (
                          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#e2e6e3] bg-[#f5f6f4] px-3.5 py-1.5 text-xs font-semibold text-[#111815] sm:min-h-[36px]">
                            <input
                              type="checkbox"
                              checked={u.role === 'teacher'}
                              onChange={() => handleToggleTeacher(u)}
                              className="h-4 w-4 accent-[#15803d]"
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
                          className="btn-pill-outline min-h-[44px] px-4 py-1.5 text-xs font-semibold sm:min-h-[36px] sm:px-3.5"
                        >
                          {isEditing ? t.common.cancel : t.settings.adjustStats}
                        </button>

                        {canGlobalDelete &&
                          onDeleteUserGlobally &&
                          !targetIsOwner &&
                          u.id !== currentUser.id && (
                            <AnimatePresence mode="wait" initial={false}>
                              {pendingDeleteUserId === u.id ? (
                                <motion.div
                                  key="confirm-del"
                                  initial={{ opacity: 0, x: 8 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: -8 }}
                                  transition={CONTENT_SLIDE_TRANSITION}
                                  className="flex items-center gap-1.5"
                                >
                                  <button
                                    type="button"
                                    disabled={deletingUserId === u.id}
                                    data-testid={`confirm-delete-user-${u.id}`}
                                    onClick={() => handleConfirmDeleteUserGlobally(u)}
                                    className="inline-flex min-h-[44px] items-center rounded-full bg-[#dc2626] px-3.5 py-1.5 text-xs font-bold text-[#ffffff] transition-opacity disabled:opacity-50 sm:min-h-[36px]"
                                  >
                                    {t.settings.confirmDeleteUserAction}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteUserId(null)}
                                    aria-label={t.common.cancel}
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#e2e6e3] text-[#5f6b65] hover:text-[#111815] sm:h-9 sm:w-9"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </motion.div>
                              ) : (
                                <motion.div
                                  key="idle-del"
                                  initial={{ opacity: 0, x: -8 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: 8 }}
                                  transition={CONTENT_SLIDE_TRANSITION}
                                >
                                  <button
                                    type="button"
                                    data-testid={`delete-user-${u.id}`}
                                    aria-label={`${t.settings.deleteUserGlobally} ${u.displayName}`}
                                    onClick={() => setPendingDeleteUserId(u.id)}
                                    className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#dc2626]/30 bg-[#fee2e2]/70 px-3 py-1.5 text-xs font-semibold text-[#dc2626] transition-colors hover:bg-[#dc2626] hover:text-[#ffffff] sm:min-h-[36px]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{t.settings.deleteUserGlobally}</span>
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          )}
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isEditing && (
                        <motion.div
                          key="owner-edit-drawer"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={ACCORDION_TRANSITION}
                          className="overflow-hidden"
                        >
                          <div className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl border border-[#e2e6e3] bg-[#f5f6f4] p-3.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5f6b65]">
                                {t.settings.pointDelta}
                              </label>
                              <input
                                type="number"
                                value={pointDelta}
                                onChange={(e) => setPointDelta(e.target.value)}
                                className="tabular-nums mt-1 w-28 rounded-xl border border-[#e2e6e3] bg-[#ffffff] px-2.5 py-2 text-base text-[#111815] outline-none focus:border-[#7c3aed] md:py-1.5 md:text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#5f6b65]">
                                {t.settings.setStreak}
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={streakInput}
                                onChange={(e) => setStreakInput(e.target.value)}
                                className="tabular-nums mt-1 w-24 rounded-xl border border-[#e2e6e3] bg-[#ffffff] px-2.5 py-2 text-base text-[#111815] outline-none focus:border-[#7c3aed] md:py-1.5 md:text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => handleApplyOwnerAdjustment(u)}
                              className="btn-pill-forest min-h-[44px] px-4 py-1.5 text-xs font-semibold sm:min-h-[36px]"
                            >
                              {t.common.save}
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-[#e2e6e3] pt-5">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#5f6b65]">
              {t.settings.allClassrooms(allClasses.length)}
            </h3>
            <ul className="mt-3 divide-y divide-[#e2e6e3]">
              {allClasses.map((cls) => (
                <li
                  key={cls.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#111815]">
                      {cls.name}
                    </p>
                    <p className="text-xs text-[#5f6b65]">
                      {t.settings.codeLabel}{' '}
                      <span className="tabular-nums font-bold text-[#15803d]">
                        {cls.joinCode}
                      </span>{' '}
                      · {t.settings.instructor}: {cls.teacherName ?? cls.teacherId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOwnerDeleteClass(cls.id)}
                    aria-label={`Delete ${cls.name}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#5f6b65] transition-colors hover:bg-[#fee2e2] hover:text-[#dc2626]"
                  >
                    <Trash2 className="h-4 w-4" />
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
