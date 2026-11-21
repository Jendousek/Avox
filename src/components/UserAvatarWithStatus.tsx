import React from 'react';

interface UserAvatarWithStatusProps {
  name: string;
  isOnline: boolean;
  onlineLabel: string;
  offlineLabel: string;
  highlight?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || '?').toUpperCase();
}

export const UserAvatarWithStatus: React.FC<UserAvatarWithStatusProps> = ({
  name,
  isOnline,
  onlineLabel,
  offlineLabel,
  highlight = false,
}) => {
  const statusLabel = isOnline ? onlineLabel : offlineLabel;

  return (
    <div className="relative inline-flex h-8 w-8 shrink-0">
      <div
        aria-hidden="true"
        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
          highlight
            ? 'bg-indigo-600 text-white'
            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
        }`}
      >
        {getInitials(name)}
      </div>
      <span
        title={statusLabel}
        aria-label={statusLabel}
        data-presence={isOnline ? 'online' : 'offline'}
        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-[#111827] transition-colors ${
          isOnline
            ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.75)]'
            : 'bg-slate-400/75 dark:bg-slate-500/80'
        }`}
      />
    </div>
  );
};
