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
    <div className="relative inline-flex h-9 w-9 shrink-0">
      <div
        aria-hidden="true"
        className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold tracking-wide transition-colors ${
          highlight
            ? 'border border-[#7c3aed] bg-[#ede9fe] text-[#4c1d95]'
            : 'border border-[#e2e6e3] bg-[#f5f6f4] text-[#0e3b2c]'
        }`}
      >
        {getInitials(name)}
      </div>
      <span
        title={statusLabel}
        aria-label={statusLabel}
        data-presence={isOnline ? 'online' : 'offline'}
        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#ffffff] transition-colors ${
          isOnline
            ? 'presence-live-dot'
            : 'bg-[#cbd5d1]'
        }`}
      />
    </div>
  );
};
