import React from 'react';

interface AvoxLogoProps {
  className?: string;
  variant?: 'light' | 'dark';
  mood?: 'neutral' | 'happy' | 'oops';
}

/**
 * Geometric Avox brand mark: open-book & apex letterform monogram
 * strictly using the app's existing forest-green, lime, and violet palette.
 */
export const AvoxLogo: React.FC<AvoxLogoProps> = ({
  className = 'h-7 w-7',
  variant = 'dark',
  mood = 'neutral',
}) => {
  const isLight = variant === 'light';
  const frameFill = isLight ? 'rgba(255,255,255,0.12)' : '#0e3b2c';
  const frameStroke = isLight ? 'rgba(255,255,255,0.28)' : '#0e3b2c';
  const mainStroke = '#ffffff';
  const accentFill =
    mood === 'oops'
      ? '#dc2626'
      : mood === 'happy'
        ? '#bef264'
        : isLight
          ? '#bef264'
          : '#7c3aed';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="10"
        fill={frameFill}
        stroke={frameStroke}
        strokeWidth="1.5"
      />
      {/* Architectural A + open-book chevron */}
      <path
        d="M10.5 25.5L18 10.5L25.5 25.5"
        stroke={mainStroke}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.2 21.2C14.8 20.1 16.4 19.6 18 19.6C19.6 19.6 21.2 20.1 22.8 21.2"
        stroke={accentFill}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Status apex spark */}
      <circle cx="27.5" cy="8.5" r="2.6" fill={accentFill} />
    </svg>
  );
};
