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
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white/95 px-4 py-3 text-xs font-medium text-slate-900 shadow-sm backdrop-blur-md dark:border-white/[0.1] dark:bg-[#111827]/95 dark:text-slate-100"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.75)]"
                />
                <span className="truncate font-mono-tabular">{message}</span>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                aria-label={t.common.close}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 shrink-0"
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
