import React from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Translations } from '../i18n/translations';
import type { OwnerOnlineAlert } from '../types';
import { formatOwnerJoinAlertText } from '../utils/presence';

interface OwnerJoinAlertsToastProps {
  alerts: OwnerOnlineAlert[];
  onDismiss: (id: string) => void;
  t: Translations;
}

export const OwnerJoinAlertsToast: React.FC<OwnerJoinAlertsToastProps> = ({
  alerts,
  onDismiss,
  t,
}) => {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2 md:bottom-5 sm:right-6"
    >
      <AnimatePresence initial={false}>
        {alerts.map((alert) => {
          const message = formatOwnerJoinAlertText(
            alert,
            t.stealth.isNowOnline,
            t.common.pts
          );

          return (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              role="status"
              data-testid="stealth-online-alert"
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border border-[#e2e6e3] bg-[#ffffff] px-4 py-3 text-xs font-semibold text-[#111815] shadow-lg shadow-[#0e3b2c]/10"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="presence-live-dot h-2.5 w-2.5 shrink-0 rounded-full"
                />
                <span className="truncate tabular-nums">{message}</span>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                aria-label={t.common.close}
                className="shrink-0 rounded-full p-1 text-[#5f6b65] transition-colors hover:bg-[#f5f6f4] hover:text-[#111815]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
