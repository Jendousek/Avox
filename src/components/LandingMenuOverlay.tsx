import React from 'react';
import { ArrowRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AppLanguage } from '../types';
import { LexiFlowLogoMark } from './IntroCurtain';

interface LandingMenuOverlayProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
}

export const LandingMenuOverlay: React.FC<LandingMenuOverlayProps> = ({
  open,
  onClose,
  onOpenAuth,
  language,
  onChangeLanguage,
}) => {
  const navLinks = [
    { label: 'Režimy učení', href: '#programs', num: '01' },
    { label: 'Třídy a balíčky', href: '#facilities', num: '02' },
    { label: 'Recenze', href: '#testimonials', num: '03' },
  ];

  const handleLinkClick = (href: string) => {
    onClose();
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="landing-menu-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          role="dialog"
          aria-modal="true"
          aria-label="Navigace"
          className="fixed inset-0 z-[150] flex flex-col justify-between bg-[#0f2f63] p-6 text-white sm:p-10"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <LexiFlowLogoMark className="h-7 w-7 text-white" />
              <span className="text-sm font-medium tracking-[0.2em] uppercase">
                LEXIFLOW
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-full border border-white/20 bg-white/10 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => onChangeLanguage('cs')}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    language === 'cs' ? 'bg-white text-[#0f2f63]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  CZ
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    language === 'en' ? 'bg-white text-[#0f2f63]' : 'text-white/80 hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Zavřít menu"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <nav className="my-auto flex flex-col gap-5 sm:gap-7">
            {navLinks.map((item, idx) => (
              <motion.a
                key={item.href}
                href={item.href}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 * idx, duration: 0.3 }}
                onClick={(e) => {
                  e.preventDefault();
                  handleLinkClick(item.href);
                }}
                className="group flex items-baseline gap-5 border-b border-white/15 pb-4 text-3xl font-medium tracking-tight transition-colors hover:text-[#c2e029] sm:text-5xl lg:text-6xl"
              >
                <span className="font-mono-tabular text-sm text-white/45 group-hover:text-[#c2e029]">
                  {item.num}
                </span>
                <span>{item.label}</span>
              </motion.a>
            ))}

            <motion.button
              type="button"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.18, duration: 0.3 }}
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="group flex items-baseline gap-5 border-b border-white/15 pb-4 text-left text-3xl font-medium tracking-tight text-[#c2e029] transition-colors hover:text-white sm:text-5xl lg:text-6xl"
            >
              <span className="font-mono-tabular text-sm text-white/45">04</span>
              <span>Spustit aplikaci</span>
            </motion.button>
          </nav>

          <div className="flex flex-col gap-4 border-t border-white/15 pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-white/70">
              Osm herních režimů, denní série a živé žebříčky tříd.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-full bg-white px-7 py-3 text-sm font-medium text-[#0f2f63] transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <span>Přihlásit se</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
