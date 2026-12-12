import React, { useId, useRef } from 'react';
import {
  Award,
  Flame,
  GraduationCap,
  Home,
  LogOut,
  Radio,
  Settings,
  Trophy,
} from 'lucide-react';
import { LayoutGroup, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { AppLanguage, AppView, Profile } from '../types';
import { canAccessTeacherStudio, isOwnerEmail } from '../utils/roles';
import { AvoxLogo } from './AvoxLogo';
import { SLIDE_SPRING, SlidingPill } from './SlidingControls';

interface HeaderProps {
  user: Profile;
  activeView: AppView;
  activeSection?: 'overview' | 'packages';
  activeClassName?: string;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onNavigate: (view: AppView) => void;
  onScrollToPackages: () => void;
  onStartQuickPractice: () => void;
  onSignOut: () => void;
  onOpenStealthModal?: () => void;
  t: Translations;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  activeView,
  activeSection = 'overview',
  activeClassName,
  language,
  onChangeLanguage,
  onNavigate,
  onScrollToPackages,
  onSignOut,
  onOpenStealthModal,
  t,
}) => {
  const canStudio = canAccessTeacherStudio(user.email, user.role);
  const ownerEligible = isOwnerEmail(user.email) && Boolean(onOpenStealthModal);
  const desktopNavGroupId = useId();
  const langGroupId = useId();
  const mobileNavGroupId = useId();

  const clickTimesRef = useRef<number[]>([]);
  const longPressTimerRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointsClick = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    const now = Date.now();
    const recent = clickTimesRef.current.filter((ts) => now - ts < 900);
    recent.push(now);
    clickTimesRef.current = recent;
    if (recent.length >= 3) {
      clickTimesRef.current = [];
      onOpenStealthModal();
    }
  };

  const handlePointsTouchStart = () => {
    if (!ownerEligible || !onOpenStealthModal) return;
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      onOpenStealthModal();
      clearLongPress();
    }, 2000);
  };

  const desktopActiveKey =
    activeView === 'dashboard'
      ? activeSection === 'packages'
        ? 'packages'
        : 'overview'
      : activeView;

  return (
    <>
      <header
        data-sticky-header="true"
        className="sticky top-0 z-40 border-b border-[#0e3b2c]/12 bg-[#ffffff]/88 backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3.5 py-2.5 sm:px-8 sm:py-3">
          {/* Left: Brand Wordmark + Active Classroom Tag */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex shrink-0 items-center gap-2 text-[#0e3b2c] transition-opacity hover:opacity-85"
            >
              <AvoxLogo variant="dark" mood="happy" className="h-7 w-7 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-[0.18em] sm:text-sm">
                AVOX
              </span>
            </button>

            {activeClassName && (
              <span className="hidden max-w-[160px] truncate rounded-full bg-[#ede9fe] px-3 py-1 text-[11px] font-semibold text-[#4c1d95] sm:inline-flex">
                {activeClassName}
              </span>
            )}
          </div>

          {/* Center: Desktop Navigation Pills with Sliding Active Indicator */}
          <LayoutGroup id={desktopNavGroupId}>
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1 rounded-full border border-[#0e3b2c]/10 bg-[#f5f6f4] p-1 md:flex"
            >
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                data-active={desktopActiveKey === 'overview' ? 'true' : 'false'}
                className={`relative inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  desktopActiveKey === 'overview'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {desktopActiveKey === 'overview' && (
                  <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.nav.dashboard}</span>
              </button>

              <button
                type="button"
                onClick={onScrollToPackages}
                data-active={desktopActiveKey === 'packages' ? 'true' : 'false'}
                className={`relative inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  desktopActiveKey === 'packages'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {desktopActiveKey === 'packages' && (
                  <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.nav.packages}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('leaderboard')}
                data-active={desktopActiveKey === 'leaderboard' ? 'true' : 'false'}
                className={`relative inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  desktopActiveKey === 'leaderboard'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {desktopActiveKey === 'leaderboard' && (
                  <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.nav.leaderboard}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('live')}
                data-testid="nav-live-btn"
                data-active={desktopActiveKey === 'live' ? 'true' : 'false'}
                className={`relative inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  desktopActiveKey === 'live'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {desktopActiveKey === 'live' && (
                  <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                )}
                <Radio className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                <span className="relative z-10">{t.nav.live}</span>
              </button>

              {canStudio && (
                <button
                  type="button"
                  onClick={() => onNavigate('studio')}
                  data-active={desktopActiveKey === 'studio' ? 'true' : 'false'}
                  className={`relative inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                    desktopActiveKey === 'studio'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {desktopActiveKey === 'studio' && (
                    <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                  )}
                  <span className="relative z-10">{t.nav.studio}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                data-active={desktopActiveKey === 'settings' ? 'true' : 'false'}
                className={`relative inline-flex h-9 items-center rounded-full px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                  desktopActiveKey === 'settings'
                    ? 'text-[#ffffff]'
                    : 'text-[#5f6b65] hover:text-[#111815]'
                }`}
              >
                {desktopActiveKey === 'settings' && (
                  <SlidingPill layoutId={`${desktopNavGroupId}-pill`} />
                )}
                <span className="relative z-10">{t.nav.settings}</span>
              </button>
            </nav>
          </LayoutGroup>

          {/* Right: AvoxPoints + Streak + Language + Sign Out */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div
              onClick={ownerEligible ? handlePointsClick : undefined}
              onTouchStart={ownerEligible ? handlePointsTouchStart : undefined}
              onTouchEnd={ownerEligible ? clearLongPress : undefined}
              onTouchCancel={ownerEligible ? clearLongPress : undefined}
              data-testid="header-lexipoints"
              className="inline-flex h-9 select-none items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 text-xs font-bold text-[#0e3b2c] whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5 shrink-0 text-[#15803d]" aria-hidden="true" />
              <span className="tabular-nums">
                {user.lexiPoints.toLocaleString('cs-CZ')}
              </span>
              <span className="hidden font-semibold text-[#15803d] sm:inline">
                AvoxPoints
              </span>
            </div>

            <div
              title={t.dashboard.dailyStreak}
              aria-label={t.dashboard.dailyStreak}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-[#ede9fe] px-2.5 text-xs font-bold text-[#4c1d95] whitespace-nowrap"
            >
              <Flame
                className={`h-3.5 w-3.5 shrink-0 ${
                  user.dailyStreak > 0 ? 'text-[#7c3aed]' : 'text-[#5f6b65]/60'
                }`}
                aria-hidden="true"
              />
              <span className="tabular-nums">{user.dailyStreak}</span>
            </div>

            <LayoutGroup id={langGroupId}>
              <div
                role="group"
                aria-label={t.settings.language}
                className="inline-flex h-9 items-center rounded-full border border-[#0e3b2c]/12 bg-[#f5f6f4] p-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => onChangeLanguage('cs')}
                  aria-pressed={language === 'cs'}
                  className={`relative inline-flex h-8 min-w-[34px] items-center justify-center rounded-full px-2 font-semibold transition-colors whitespace-nowrap ${
                    language === 'cs'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {language === 'cs' && <SlidingPill layoutId={`${langGroupId}-pill`} />}
                  <span className="relative z-10">CZ</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  aria-pressed={language === 'en'}
                  className={`relative inline-flex h-8 min-w-[34px] items-center justify-center rounded-full px-2 font-semibold transition-colors whitespace-nowrap ${
                    language === 'en'
                      ? 'text-[#ffffff]'
                      : 'text-[#5f6b65] hover:text-[#111815]'
                  }`}
                >
                  {language === 'en' && <SlidingPill layoutId={`${langGroupId}-pill`} />}
                  <span className="relative z-10">EN</span>
                </button>
              </div>
            </LayoutGroup>

            <button
              type="button"
              onClick={onSignOut}
              className="btn-pill-outline hidden h-9 items-center gap-1.5 px-3.5 text-xs font-semibold whitespace-nowrap md:inline-flex"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.nav.signOutShort}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Bottom Navigation with Sliding Active Bar */}
      <LayoutGroup id={mobileNavGroupId}>
        <nav
          aria-label="Mobile navigation"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-[#0e3b2c]/12 bg-[#ffffff]/92 backdrop-blur-md md:hidden"
        >
          <div
            className={`mx-auto grid h-14 max-w-md items-center ${
              canStudio ? 'grid-cols-5' : 'grid-cols-4'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeView === 'dashboard' ? 'text-[#0e3b2c]' : 'text-[#5f6b65]'
              }`}
            >
              {activeView === 'dashboard' && (
                <>
                  <motion.span
                    layoutId={`${mobileNavGroupId}-bar`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute top-0 left-4 right-4 h-[2.5px] rounded-full bg-[#15803d]"
                  />
                  <motion.span
                    layoutId={`${mobileNavGroupId}-pill`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute inset-x-2 inset-y-1.5 z-0 rounded-2xl bg-[#dcfce7]/55"
                  />
                </>
              )}
              <Home
                className={`relative z-10 h-4 w-4 ${
                  activeView === 'dashboard' ? 'text-[#15803d]' : 'text-[#5f6b65]'
                }`}
                aria-hidden="true"
              />
              <span className="relative z-10">{t.nav.dashboard}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeView === 'leaderboard' ? 'text-[#0e3b2c]' : 'text-[#5f6b65]'
              }`}
            >
              {activeView === 'leaderboard' && (
                <>
                  <motion.span
                    layoutId={`${mobileNavGroupId}-bar`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute top-0 left-4 right-4 h-[2.5px] rounded-full bg-[#7c3aed]"
                  />
                  <motion.span
                    layoutId={`${mobileNavGroupId}-pill`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute inset-x-2 inset-y-1.5 z-0 rounded-2xl bg-[#ede9fe]/60"
                  />
                </>
              )}
              <Trophy
                className={`relative z-10 h-4 w-4 ${
                  activeView === 'leaderboard' ? 'text-[#7c3aed]' : 'text-[#5f6b65]'
                }`}
                aria-hidden="true"
              />
              <span className="relative z-10">{t.nav.leaderboard}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('live')}
              className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeView === 'live' ? 'text-[#0e3b2c]' : 'text-[#5f6b65]'
              }`}
            >
              {activeView === 'live' && (
                <>
                  <motion.span
                    layoutId={`${mobileNavGroupId}-bar`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute top-0 left-3 right-3 h-[2.5px] rounded-full bg-[#15803d]"
                  />
                  <motion.span
                    layoutId={`${mobileNavGroupId}-pill`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute inset-x-1.5 inset-y-1.5 z-0 rounded-2xl bg-[#dcfce7]/55"
                  />
                </>
              )}
              <Radio
                className={`relative z-10 h-4 w-4 ${
                  activeView === 'live' ? 'text-[#15803d]' : 'text-[#5f6b65]'
                }`}
                aria-hidden="true"
              />
              <span className="relative z-10">{t.nav.liveShort}</span>
            </button>

            {canStudio && (
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  activeView === 'studio' ? 'text-[#0e3b2c]' : 'text-[#5f6b65]'
                }`}
              >
                {activeView === 'studio' && (
                  <>
                    <motion.span
                      layoutId={`${mobileNavGroupId}-bar`}
                      aria-hidden="true"
                      transition={SLIDE_SPRING}
                      className="pointer-events-none absolute top-0 left-4 right-4 h-[2.5px] rounded-full bg-[#15803d]"
                    />
                    <motion.span
                      layoutId={`${mobileNavGroupId}-pill`}
                      aria-hidden="true"
                      transition={SLIDE_SPRING}
                      className="pointer-events-none absolute inset-x-2 inset-y-1.5 z-0 rounded-2xl bg-[#dcfce7]/55"
                    />
                  </>
                )}
                <GraduationCap
                  className={`relative z-10 h-4 w-4 ${
                    activeView === 'studio' ? 'text-[#15803d]' : 'text-[#5f6b65]'
                  }`}
                  aria-hidden="true"
                />
                <span className="relative z-10">{t.nav.studio}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeView === 'settings' ? 'text-[#0e3b2c]' : 'text-[#5f6b65]'
              }`}
            >
              {activeView === 'settings' && (
                <>
                  <motion.span
                    layoutId={`${mobileNavGroupId}-bar`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute top-0 left-4 right-4 h-[2.5px] rounded-full bg-[#7c3aed]"
                  />
                  <motion.span
                    layoutId={`${mobileNavGroupId}-pill`}
                    aria-hidden="true"
                    transition={SLIDE_SPRING}
                    className="pointer-events-none absolute inset-x-2 inset-y-1.5 z-0 rounded-2xl bg-[#ede9fe]/60"
                  />
                </>
              )}
              <Settings
                className={`relative z-10 h-4 w-4 ${
                  activeView === 'settings' ? 'text-[#7c3aed]' : 'text-[#5f6b65]'
                }`}
                aria-hidden="true"
              />
              <span className="relative z-10">{t.nav.settings}</span>
            </button>
          </div>
        </nav>
      </LayoutGroup>
    </>
  );
};
