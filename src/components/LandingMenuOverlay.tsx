import React, { useEffect, useId, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { AppLanguage } from '../types';
import { smoothScrollToId } from '../utils/smoothScroll';
import { AvoxLogo } from './AvoxLogo';
import { SlidingPill } from './SlidingControls';

interface LandingMenuOverlayProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenLiveGuest?: () => void;
  onNavigateSection?: (href: string) => void;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
}

export const LandingMenuOverlay: React.FC<LandingMenuOverlayProps> = ({
  open,
  onClose,
  onOpenAuth,
  onOpenLiveGuest,
  onNavigateSection,
  language,
  onChangeLanguage,
}) => {
  const isCs = language === 'cs';
  const pendingScrollTimerRef = useRef<number | null>(null);
  const menuLangGroupId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (pendingScrollTimerRef.current !== null) {
        window.clearTimeout(pendingScrollTimerRef.current);
      }
    };
  }, []);

  const navLinks = [
    {
      label: isCs ? 'Režimy učení' : 'Learning Modes',
      href: '#programs',
      num: '01',
    },
    {
      label: isCs ? 'Třídy a balíčky' : 'Classes & Decks',
      href: '#facilities',
      num: '02',
    },
    {
      label: isCs ? 'Jak to funguje' : 'How It Works',
      href: '#testimonials',
      num: '03',
    },
  ];

  const handleLinkClick = (href: string) => {
    if (pendingScrollTimerRef.current !== null) {
      window.clearTimeout(pendingScrollTimerRef.current);
    }
    onClose();
    pendingScrollTimerRef.current = window.setTimeout(() => {
      pendingScrollTimerRef.current = null;
      if (onNavigateSection) {
        onNavigateSection(href);
      } else {
        smoothScrollToId(href, { extraGapPx: 16, ignoreStickyHeader: true });
      }
    }, 90);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="landing-menu-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          role="dialog"
          aria-modal="true"
          aria-label={isCs ? 'Navigace' : 'Navigation'}
          className="pb-safe-lg fixed inset-0 z-[150] flex h-[100dvh] flex-col justify-between overflow-y-auto bg-[#0e3b2c] p-5 text-[#ffffff] sm:p-10"
        >
          <div className="flex items-center justify-between border-b border-white/15 pb-5">
            <div className="flex items-center gap-3">
              <AvoxLogo variant="light" className="h-8 w-8" />
              <span className="text-sm font-bold tracking-[0.18em] uppercase text-[#ffffff]">
                AVOX
              </span>
            </div>

            <div className="flex items-center gap-2">
              <LayoutGroup id={menuLangGroupId}>
                <div className="flex items-center rounded-full border border-white/20 bg-white/10 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cs')}
                    aria-pressed={language === 'cs'}
                    className={`relative inline-flex min-h-[40px] min-w-[44px] items-center justify-center overflow-hidden rounded-full px-3 font-semibold transition-colors whitespace-nowrap ${
                      language === 'cs'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/70 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'cs' && (
                      <SlidingPill
                        layoutId={`${menuLangGroupId}-pill`}
                        className="rounded-full bg-[#ffffff]"
                      />
                    )}
                    <span className="relative z-10">CZ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('en')}
                    aria-pressed={language === 'en'}
                    className={`relative inline-flex min-h-[40px] min-w-[44px] items-center justify-center overflow-hidden rounded-full px-3 font-semibold transition-colors whitespace-nowrap ${
                      language === 'en'
                        ? 'text-[#0e3b2c]'
                        : 'text-white/70 hover:text-[#ffffff]'
                    }`}
                  >
                    {language === 'en' && (
                      <SlidingPill
                        layoutId={`${menuLangGroupId}-pill`}
                        className="rounded-full bg-[#ffffff]"
                      />
                    )}
                    <span className="relative z-10">EN</span>
                  </button>
                </div>
              </LayoutGroup>

              <button
                type="button"
                onClick={onClose}
                aria-label={isCs ? 'Zavřít menu' : 'Close menu'}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[#ffffff] transition-colors hover:bg-[#ffffff] hover:text-[#0e3b2c] active:scale-[0.98]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <nav className="my-auto flex flex-col gap-5 sm:gap-7">
            {navLinks.map((item, idx) => (
              <motion.a
                key={item.href}
                href={item.href}
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.04 * idx, duration: 0.24 }}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.href);
                }}
                className="group flex items-baseline gap-5 border-b border-white/15 pb-4 text-3xl font-semibold tracking-tight text-[#ffffff] transition-colors hover:border-[#bef264] hover:text-[#bef264] sm:text-5xl"
              >
                <span className="tabular-nums text-sm font-medium text-white/50 transition-colors group-hover:text-[#bef264]">
                  {item.num}
                </span>
                <span>{item.label}</span>
              </motion.a>
            ))}

            {onOpenLiveGuest && (
              <motion.button
                type="button"
                initial={{ opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.12, duration: 0.24 }}
                onClick={() => {
                  onClose();
                  onOpenLiveGuest();
                }}
                className="group flex items-baseline gap-5 border-b border-white/15 pb-4 text-left text-3xl font-semibold tracking-tight text-[#ffffff] transition-colors hover:border-[#bef264] hover:text-[#bef264] sm:text-5xl"
              >
                <span className="tabular-nums text-sm font-medium text-white/50 group-hover:text-[#bef264]">
                  04
                </span>
                <span>{isCs ? 'Live Aréna (PIN)' : 'Live Arena (PIN)'}</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              initial={{ opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.14, duration: 0.24 }}
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="group flex items-baseline gap-5 border-b border-white/15 pb-4 text-left text-3xl font-semibold tracking-tight text-[#bef264] transition-colors hover:border-[#ffffff] hover:text-[#ffffff] sm:text-5xl"
            >
              <span className="tabular-nums text-sm font-medium text-white/50 group-hover:text-[#ffffff]">
                {onOpenLiveGuest ? '05' : '04'}
              </span>
              <span>{isCs ? 'Spustit aplikaci' : 'Launch App'}</span>
            </motion.button>
          </nav>

          <div className="flex flex-col gap-4 border-t border-white/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-white/70">
              {isCs
                ? 'Osm herních režimů, denní série a živé žebříčky tříd.'
                : 'Eight interactive modes, daily streaks, and live classroom rankings.'}
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="btn-pill-lime inline-flex h-12 items-center justify-center gap-2.5 px-7 text-sm font-semibold whitespace-nowrap"
            >
              <span>{isCs ? 'Přihlásit se' : 'Sign In'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
