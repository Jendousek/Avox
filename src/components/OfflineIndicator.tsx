import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Translations } from '../i18n/translations';

interface OfflineIndicatorProps {
  t: Translations;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ t }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border border-[#e2e6e3] bg-[#ffffff] px-4 py-2 text-xs font-semibold text-[#111815] shadow-lg md:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#7c3aed]" aria-hidden="true" />
      <span>{t.pwa.offlineMsg}</span>
    </div>
  );
};
