import React from 'react';
import { motion } from 'motion/react';

interface AvoxLogoProps {
  className?: string;
  variant?: 'light' | 'dark';
  mood?: 'neutral' | 'happy' | 'oops';
  animateEntrance?: boolean;
}

const IVERSON_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Geometric AV+O brand monogram: sharp angled A and V strokes interlocking
 * with a central geometric circle in deep forest green (or light/white on dark surfaces).
 */
export const AvoxLogo: React.FC<AvoxLogoProps> = ({
  className = 'h-7 w-7',
  variant = 'dark',
  mood = 'neutral',
  animateEntrance = false,
}) => {
  const isLight = variant === 'light';
  const strokeMain = isLight ? '#ffffff' : '#0e3b2c';
  const circleStroke =
    mood === 'oops'
      ? '#dc2626'
      : isLight
        ? mood === 'happy'
          ? '#bef264'
          : '#ffffff'
        : '#0e3b2c';

  if (animateEntrance) {
    return (
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-hidden="true"
      >
        {/* Central O circle enters first with crisp scale & path draw */}
        <motion.circle
          cx="24"
          cy="24"
          r="9"
          stroke={circleStroke}
          strokeWidth="2.9"
          initial={{ pathLength: 0, scale: 0.72, opacity: 0 }}
          animate={{ pathLength: 1, scale: 1, opacity: 1 }}
          transition={{ duration: 0.48, ease: IVERSON_EASE }}
          style={{ transformOrigin: '24px 24px' }}
        />

        {/* Sharp angled A stroke interlocking with O */}
        <motion.path
          d="M7.5 38.5L20.5 9.5L30.35 30.35"
          stroke={strokeMain}
          strokeWidth="3.1"
          strokeLinecap="square"
          strokeLinejoin="miter"
          initial={{ pathLength: 0, opacity: 0, y: 6 }}
          animate={{ pathLength: 1, opacity: 1, y: 0 }}
          transition={{ duration: 0.52, delay: 0.16, ease: IVERSON_EASE }}
        />

        {/* Sharp angled V stroke interlocking from opposite diagonal */}
        <motion.path
          d="M17.65 17.65L27.5 38.5L40.5 9.5"
          stroke={strokeMain}
          strokeWidth="3.1"
          strokeLinecap="square"
          strokeLinejoin="miter"
          initial={{ pathLength: 0, opacity: 0, y: -6 }}
          animate={{ pathLength: 1, opacity: 1, y: 0 }}
          transition={{ duration: 0.52, delay: 0.22, ease: IVERSON_EASE }}
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="24"
        cy="24"
        r="9"
        stroke={circleStroke}
        strokeWidth="2.9"
      />
      <path
        d="M7.5 38.5L20.5 9.5L30.35 30.35"
        stroke={strokeMain}
        strokeWidth="3.1"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path
        d="M17.65 17.65L27.5 38.5L40.5 9.5"
        stroke={strokeMain}
        strokeWidth="3.1"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
};
