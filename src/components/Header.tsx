import React, { useRef } from 'react';
import {
  Award,
  Flame,
  GraduationCap,
  Home,
  LogOut,
  Settings,
  Trophy,
} from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage, AppView, Profile } from '../types';
import { canAccessTeacherStudio, isOwnerEmail } from '../utils/roles';
import { LexiMascot } from './LexiMascot';

interface HeaderProps {
  user: Profile;
  activeView: AppView;
  activeClassName?: string;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onNavigate: (view: AppView) => void;
  onScrollToPackages?: () => void;
  onStartQuickPractice: () => void;
  onSignOut?: () => void;
  onOpenStealthModal?: () => void;
  t: Translations;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  activeView,
  activeClassName,
  language,
  onChangeLanguage,
  onNavigate,
  onScrollToPackages,
  onStartQuickPractice,
  onSignOut,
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

  const mobileNavItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: <Home className="h-4 w-4" /> },
    { id: 'leaderboard', label: t.nav.leaderboard, icon: <Trophy className="h-4 w-4" /> },
    ...(showStudio
      ? [{ id: 'studio' as AppView, label: t.nav.studio, icon: <GraduationCap className="h-4 w-4" /> }]
      : []),
    { id: 'settings', label: t.nav.settings, icon: <Settings className="h-4 w-4" /> },
  ];

  const desktopLinks: Array<{
    key: string;
    label: string;
    isActive: boolean;
    onClick: () => void;
  }> = [
    {
      key: 'dashboard',
      label: t.nav.dashboard,
      isActive: activeView === 'dashboard',
      onClick: () => onNavigate('dashboard'),
    },
    {
      key: 'packages',
      label: t.nav.packages,
      isActive: false,
      onClick: () => {
        if (onScrollToPackages) {
          onScrollToPackages();
        } else {
          onNavigate('dashboard');
        }
      },
    },
    {
      key: 'leaderboard',
      label: t.nav.leaderboard,
      isActive: activeView === 'leaderboard',
      onClick: () => onNavigate('leaderboard'),
    },
    ...(showStudio
      ? [
          {
            key: 'studio',
            label: t.nav.studio,
            isActive: activeView === 'studio',
            onClick: () => onNavigate('studio'),
          },
        ]
      : []),
    {
      key: 'settings',
      label: t.nav.settings,
      isActive: activeView === 'settings',
      onClick: () => onNavigate('settings'),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 h-[68px] border-b border-[#e2e6e3] bg-[#ffffff]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-8">
          {/* Left: Mascot Wordmark + Lavender Class Badge */}
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-2.5 rounded-full text-left whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#0e3b2c]"
            >
              <LexiMascot variant="dark" className="h-8 w-8" />
              <span className="text-sm font-bold uppercase tracking-[0.18em] text-[#0e3b2c]">
                LEXIFLOW
              </span>
            </button>
            {activeClassName && (
              <span className="hidden max-w-[160px] truncate rounded-full bg-[#ede9fe] px-3 py-1 text-xs font-semibold text-[#4c1d95] lg:inline-block">
                {activeClassName}
              </span>
            )}
          </div>

          {/* Center: Clean Warm Stone Pill Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 rounded-full bg-[#f5f6f4] p-1 md:flex"
          >
            {desktopLinks.map((link) => (
              <button
                key={link.key}
                type="button"
                onClick={link.onClick}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  link.isActive
                    ? 'bg-[#0e3b2c] text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Right: Mint LexiPoints Pill + Violet Streak Pill + Language + Sign Out */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <div
              onClick={ownerEligible ? handlePointsClick : undefined}
              onTouchStart={ownerEligible ? handlePointsTouchStart : undefined}
              onTouchEnd={ownerEligible ? handlePointsTouchEnd : undefined}
              onTouchCancel={ownerEligible ? handlePointsTouchEnd : undefined}
              data-testid="header-lexipoints"
              className="inline-flex cursor-default select-none items-center gap-1.5 rounded-full bg-[#dcfce7] px-3.5 py-1.5 text-xs font-semibold text-[#0e3b2c] whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" />
              <span className="tabular-nums font-bold">
                {user.lexiPoints.toLocaleString('cs-CZ')}
              </span>
              <span className="hidden text-[11px] font-medium text-[#15803d] xl:inline">
                LexiPoints
              </span>
            </div>

            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold tabular-nums whitespace-nowrap ${
                user.dailyStreak > 0
                  ? 'bg-[#ede9fe] text-[#4c1d95]'
                  : 'bg-[#f5f6f4] text-[#5f6b65]'
              }`}
              title={t.dashboard.dailyStreak}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  user.dailyStreak > 0 ? 'text-[#7c3aed]' : 'text-[#5f6b65]'
                }`}
                aria-hidden="true"
              />
              <span>{user.dailyStreak}</span>
            </span>

            {/* Language Switcher */}
            <div
              className="flex items-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] p-0.5"
              role="group"
              aria-label={t.settings.language}
            >
              <button
                type="button"
                onClick={() => onChangeLanguage('cs')}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                  language === 'cs'
                    ? 'bg-[#0e3b2c] text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                CZ
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider transition-colors whitespace-nowrap ${
                  language === 'en'
                    ? 'bg-[#0e3b2c] text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                EN
              </button>
            </div>

            {onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                className="btn-pill-outline hidden h-9 shrink-0 items-center gap-1.5 px-3.5 text-xs font-semibold whitespace-nowrap sm:inline-flex"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.nav.signOutShort}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartQuickPractice}
                className="btn-pill-forest hidden h-9 shrink-0 items-center justify-center px-4 text-xs font-semibold whitespace-nowrap sm:inline-flex"
              >
                {t.nav.startPractice}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Compact Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="pb-safe fixed bottom-0 left-0 right-0 z-40 border-t border-[#e2e6e3] bg-[#ffffff]/95 backdrop-blur-md md:hidden"
      >
        <div
          className={`grid h-14 items-center ${
            mobileNavItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {mobileNavItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  isActive
                    ? 'text-[#0e3b2c]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                <span
                  className={isActive ? 'text-[#15803d]' : 'text-[#5f6b65]'}
                >
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
