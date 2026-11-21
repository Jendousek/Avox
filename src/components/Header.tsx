import React, { useRef } from 'react';
import {
  Award,
  BookOpen,
  Flame,
  GraduationCap,
  Home,
  Settings,
  Trophy,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage, AppView, Profile } from '../types';
import { canAccessTeacherStudio, isOwnerEmail } from '../utils/roles';

interface HeaderProps {
  user: Profile;
  activeView: AppView;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onNavigate: (view: AppView) => void;
  onStartQuickPractice: () => void;
  onOpenStealthModal?: () => void;
  t: Translations;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  activeView,
  language,
  onChangeLanguage,
  onNavigate,
  onStartQuickPractice,
  onOpenStealthModal,
  t,
}) => {
  const showStudio = canAccessTeacherStudio(user.email, user.role);
  const ownerEligible = isOwnerEmail(user.email);

  const clickTimestampsRef = useRef<number[]>([]);
  const pressTimerRef = useRef<number | null>(null);

  const handlePointsClick = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    const now = Date.now();
    const recent = clickTimestampsRef.current.filter((ts) => now - ts < 750);
    recent.push(now);
    clickTimestampsRef.current = recent;
    if (recent.length >= 3) {
      clickTimestampsRef.current = [];
      onOpenStealthModal();
    }
  };

  const handlePointsTouchStart = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    pressTimerRef.current = window.setTimeout(() => {
      onOpenStealthModal();
    }, 2000);
  };

  const handlePointsTouchEnd = () => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const navItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: <Home className="h-5 w-5" /> },
    { id: 'leaderboard', label: t.nav.leaderboard, icon: <Trophy className="h-5 w-5" /> },
    ...(showStudio
      ? [{ id: 'studio' as AppView, label: t.nav.studio, icon: <GraduationCap className="h-5 w-5" /> }]
      : []),
    { id: 'settings', label: t.nav.settings, icon: <Settings className="h-5 w-5" /> },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-black/[0.06] bg-white/90 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0B0F19]/90">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-500 rounded-md"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-indigo-600">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t.common.appName}
            </span>
          </button>

          {/* Zone 2: Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-slate-900 dark:bg-indigo-500" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language Switcher + Stats + Primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="flex items-center rounded-lg border border-black/[0.06] bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-slate-900"
              role="group"
              aria-label={t.settings.language}
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('cs')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  language === 'cs'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-indigo-600 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                CZ
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-2xs dark:bg-indigo-600 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                EN
              </button>
            </div>

            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span
                className="inline-flex items-center gap-1 whitespace-nowrap"
                title={t.dashboard.dailyStreak}
              >
                <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {user.dailyStreak}{t.common.daysShort}
                </span>
              </span>

              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>

              <div
                onClick={ownerEligible ? handlePointsClick : undefined}
                onTouchStart={ownerEligible ? handlePointsTouchStart : undefined}
                onTouchEnd={ownerEligible ? handlePointsTouchEnd : undefined}
                onTouchCancel={ownerEligible ? handlePointsTouchEnd : undefined}
                data-testid="header-lexipoints"
                className="inline-flex select-none items-center gap-1 whitespace-nowrap"
              >
                <Award className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {user.lexiPoints.toLocaleString()}
                </span>
                <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                  {t.common.pts}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartQuickPractice}
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-transform hover:bg-slate-800 active:scale-[0.98] dark:bg-indigo-600 dark:hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              {t.nav.startPractice}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-black/[0.06] bg-white/95 backdrop-blur-md pb-safe dark:border-white/[0.08] dark:bg-[#0B0F19]/95 md:hidden"
      >
        <div
          className={`grid h-15 items-center ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
