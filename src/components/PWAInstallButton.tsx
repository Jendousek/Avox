import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Translations } from '../i18n/translations';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
  t: Translations;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  t,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          variant === 'card'
            ? 'btn-pill-forest inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-5 whitespace-nowrap text-xs font-semibold'
            : 'btn-pill-outline inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-4 whitespace-nowrap text-xs font-semibold'
        }
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.pwa.installApp}</span>
      </button>
    );
  }

  if (isIOS || variant === 'card') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'btn-pill-outline inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-5 whitespace-nowrap text-xs font-semibold'
              : 'btn-pill-outline inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-4 whitespace-nowrap text-xs font-semibold'
          }
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isIOS ? t.pwa.installIOS : t.pwa.addToHome}</span>
        </button>

        <AnimatePresence>
          {showIOSGuide && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="perspective-1200 fixed inset-0 z-50 flex items-center justify-center bg-[#0e3b2c]/55 p-3 backdrop-blur-sm sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pwa-guide-title"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowIOSGuide(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, rotateX: 7, y: 12 }}
                animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, rotateX: 5, y: 8 }}
                transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                className="editorial-popup-panel max-h-[90dvh] w-full max-w-sm overflow-y-auto p-5 text-[#111815] sm:p-6"
              >
              <div className="flex items-start justify-between gap-4 border-b border-[#e2e6e3] pb-4">
                <h3
                  id="pwa-guide-title"
                  className="text-xl font-bold text-[#111815]"
                >
                  {t.pwa.guideTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t.common.close}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e2e6e3] bg-[#f5f6f4] text-[#5f6b65] transition-colors hover:border-[#0e3b2c] hover:bg-[#0e3b2c] hover:text-[#ffffff]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5f6b65]">
                <p>{t.pwa.guideIntro}</p>
                <ol className="list-decimal space-y-2 pl-4">
                  <li className="flex items-start gap-1.5">
                    <Share
                      className="mt-1 h-3.5 w-3.5 shrink-0 text-[#15803d]"
                      aria-hidden="true"
                    />
                    <span>{t.pwa.guideStep1}</span>
                  </li>
                  <li>{t.pwa.guideStep2}</li>
                </ol>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="btn-pill-forest mt-6 min-h-[44px] w-full text-xs font-semibold uppercase tracking-[0.1em]"
              >
                {t.common.done}
              </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </>
    );
  }

  return null;
};
