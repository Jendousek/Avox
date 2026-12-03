import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface IntroCurtainProps {
  visible: boolean;
  onFinish: () => void;
}

export const LexiFlowLogoMark: React.FC<{ className?: string }> = ({
  className = 'h-6 w-6',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M5 9.5C5 7.567 6.567 6 8.5 6H15.5C16.88 6 18 7.119 18 8.5V28.5C18 27.395 17.105 26.5 16 26.5H8.5C6.567 26.5 5 24.933 5 23V9.5Z"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M31 9.5C31 7.567 29.433 6 27.5 6H20.5C19.12 6 18 7.119 18 8.5V28.5C18 27.395 18.895 26.5 20 26.5H27.5C29.433 26.5 31 24.933 31 23V9.5Z"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M9.5 15.5C11.2 13.6 13.8 13.6 15.2 15.2"
      stroke="#5790e6"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M25.5 11.5L26.3 13.7L28.5 14.5L26.3 15.3L25.5 17.5L24.7 15.3L22.5 14.5L24.7 13.7L25.5 11.5Z"
      fill="#c2e029"
    />
  </svg>
);

export const IntroCurtain: React.FC<IntroCurtainProps> = ({
  visible,
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let frameId = 0;
    const duration = 1280;
    const start = performance.now();

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      setProgress(Math.round(easeInOutCubic(elapsed) * 100));
      if (elapsed < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        window.setTimeout(onFinish, 140);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [visible, onFinish]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="intro-curtain"
          initial={{ y: 0 }}
          exit={{ y: '-100%' }}
          transition={{ duration: 0.85, ease: [0.76, 0, 0.24, 1] }}
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#0f2f63] text-white"
          aria-hidden="true"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="flex flex-col items-center gap-5"
          >
            <div className="flex items-center gap-3.5">
              <LexiFlowLogoMark className="h-9 w-9 text-white" />
              <span className="text-2xl font-medium tracking-[0.22em] uppercase">
                LEXIFLOW
              </span>
            </div>

            <div className="relative h-[1px] w-40 overflow-hidden bg-white/20">
              <div
                className="absolute inset-y-0 left-0 bg-[#c2e029] transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>

            <span className="font-mono-tabular text-[11px] tracking-[0.2em] text-white/60">
              {progress}%
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
