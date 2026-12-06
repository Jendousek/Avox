import React, { useEffect } from 'react';
import { motion } from 'motion/react';

export const SLIDE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 36,
  mass: 0.75,
};

export const CONTENT_SLIDE_TRANSITION = {
  duration: 0.15,
  ease: [0.22, 1, 0.36, 1] as const,
};

export const ACCORDION_TRANSITION = {
  duration: 0.18,
  ease: [0.22, 1, 0.36, 1] as const,
};

interface SlidingPillProps {
  layoutId: string;
  activeColor?: string;
  className?: string;
}

/**
 * Shared spring-driven active pill backdrop for segmented controls, tab bars,
 * and pill selectors. Always sits at z-0 behind `relative z-10` button content.
 */
export const SlidingPill: React.FC<SlidingPillProps> = ({
  layoutId,
  activeColor,
  className = 'rounded-full bg-[#0e3b2c]',
}) => {
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      initial={false}
      animate={activeColor ? { backgroundColor: activeColor } : undefined}
      transition={SLIDE_SPRING}
      className={`pointer-events-none absolute inset-0 z-0 ${className}`}
    />
  );
};

interface SlidingSwitchTrackProps {
  checked: boolean;
  trackOnClassName?: string;
  trackOffClassName?: string;
  knobClassName?: string;
}

/**
 * Spring-animated sliding thumb track for binary switch controls.
 */
export const SlidingSwitchTrack: React.FC<SlidingSwitchTrackProps> = ({
  checked,
  trackOnClassName = 'bg-[#15803d]',
  trackOffClassName = 'bg-[#e2e6e3]',
  knobClassName = 'bg-[#ffffff]',
}) => {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
        checked ? trackOnClassName : trackOffClassName
      }`}
    >
      <motion.span
        initial={false}
        animate={{ x: checked ? 12 : 0 }}
        transition={SLIDE_SPRING}
        className={`block h-3 w-3 rounded-full shadow-sm ${knobClassName}`}
      />
    </span>
  );
};

interface ViewTransitionFrameProps {
  direction: number;
  className?: string;
  onEnterMount?: () => void;
  children: React.ReactNode;
}

/**
 * Fluid view transition wrapper that fires `onEnterMount` on initial mount
 * (after AnimatePresence exit completes) so cross-view scroll glides accurately.
 */
export const ViewTransitionFrame: React.FC<ViewTransitionFrameProps> = ({
  direction,
  className,
  onEnterMount,
  children,
}) => {
  useEffect(() => {
    onEnterMount?.();
    // Intentionally run once per mounted view instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const enterX = direction === 0 ? 0 : direction > 0 ? 18 : -18;
  const exitX = direction === 0 ? 0 : direction > 0 ? -14 : 14;

  return (
    <motion.div
      initial={{ opacity: 0, x: enterX }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: exitX }}
      transition={CONTENT_SLIDE_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
};
