import React from 'react';

interface LexiMascotProps {
  variant?: 'light' | 'dark';
  mood?: 'neutral' | 'happy' | 'oops';
  className?: string;
}

/**
 * Editorial geometric SVG mascot:
 * Small tailored cat in a neat suit with lapels & tie, holding an open book,
 * and wearing a tiny 3-point crown.
 */
export const LexiMascot: React.FC<LexiMascotProps> = ({
  variant = 'dark',
  mood = 'neutral',
  className = 'h-8 w-8',
}) => {
  const strokeMain = variant === 'light' ? '#ffffff' : '#0e3b2c';
  const fillBody = variant === 'light' ? '#0e3b2c' : '#ffffff';
  const suitFill = variant === 'light' ? 'rgba(255,255,255,0.14)' : '#f5f6f4';
  const crownFill = variant === 'light' ? '#bef264' : '#7c3aed';
  const crownStroke = variant === 'light' ? '#bef264' : '#4c1d95';
  const bookAccent = variant === 'light' ? '#bef264' : '#15803d';
  const tieFill = variant === 'light' ? '#c4b5fd' : '#7c3aed';

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Tiny 3-point crown */}
      <path
        d="M17.5 11.5L19.5 6L24 9.5L28.5 6L30.5 11.5H17.5Z"
        fill={crownFill}
        stroke={crownStroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Cat head & ears */}
      <path
        d="M15 17.5L14 11L19.5 14C21 13.5 22.5 13.3 24 13.3C25.5 13.3 27 13.5 28.5 14L34 11L33 17.5C34.2 19 34.8 20.8 34.8 22.8C34.8 27.6 30.2 31 24 31C17.8 31 13.2 27.6 13.2 22.8C13.2 20.8 13.8 19 15 17.5Z"
        fill={fillBody}
        stroke={strokeMain}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Reactive eyes */}
      {mood === 'happy' ? (
        <>
          <path
            d="M18.2 22.2C18.8 20.8 20.6 20.8 21.2 22.2"
            stroke={strokeMain}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M26.8 22.2C27.4 20.8 29.2 20.8 29.8 22.2"
            stroke={strokeMain}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      ) : mood === 'oops' ? (
        <>
          <path
            d="M18.3 21.5L21 22.8M21 21.5L18.3 22.8"
            stroke={strokeMain}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M27 21.5L29.7 22.8M29.7 21.5L27 22.8"
            stroke={strokeMain}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx="19.6" cy="21.8" r="1.45" fill={strokeMain} />
          <circle cx="28.4" cy="21.8" r="1.45" fill={strokeMain} />
        </>
      )}

      {/* Nose & whiskers */}
      <path
        d="M23.1 24.4H24.9L24 25.5L23.1 24.4Z"
        fill={tieFill}
      />
      <path
        d="M11 23.2L14.5 23.8M11.2 25.8L14.6 25.4M37 23.2L33.5 23.8M36.8 25.8L33.4 25.4"
        stroke={strokeMain}
        strokeWidth="1.25"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Tailored suit shoulders, lapels & tie */}
      <path
        d="M12.5 41.5C12.5 35.6 17.2 31.8 24 31.8C30.8 31.8 35.5 35.6 35.5 41.5H12.5Z"
        fill={suitFill}
        stroke={strokeMain}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M20.5 32.2L24 37.5L27.5 32.2"
        stroke={strokeMain}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M24 34.4L25.2 36.8L24 40.5L22.8 36.8L24 34.4Z"
        fill={tieFill}
      />

      {/* Open book held in front */}
      <path
        d="M15.5 37.2C15.5 36.1 16.4 35.4 17.5 35.4H22.6C23.4 35.4 24 36 24 36.8V44.2C24 43.6 23.4 43.1 22.7 43.1H17.3C16.3 43.1 15.5 42.3 15.5 41.3V37.2Z"
        fill={fillBody}
        stroke={strokeMain}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M32.5 37.2C32.5 36.1 31.6 35.4 30.5 35.4H25.4C24.6 35.4 24 36 24 36.8V44.2C24 43.6 24.6 43.1 25.3 43.1H30.7C31.7 43.1 32.5 42.3 32.5 41.3V37.2Z"
        fill={fillBody}
        stroke={strokeMain}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M18 38.6H21.4M26.6 38.6H30"
        stroke={bookAccent}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
};
