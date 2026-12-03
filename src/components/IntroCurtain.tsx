import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { LexiMascot } from './LexiMascot';

interface IntroCurtainProps {
  visible: boolean;
  onFinish: () => void;
}

export const LexiFlowLogoMark: React.FC<{
  className?: string;
  variant?: 'light' | 'dark';
  mood?: 'neutral' | 'happy' | 'oops';
}> = ({ className = 'h-7 w-7', variant = 'dark', mood = 'neutral' }) => (
  <LexiMascot variant={variant} mood={mood} className={className} />
);

export const IntroCurtain: React.FC<IntroCurtainProps> = ({
  visible,
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let frameId = 0;
    const duration = 900;
    const start = performance.now();

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      setProgress(Math.round(easeInOutCubic(elapsed) * 100));
      if (elapsed < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        window.setTimeout(onFinish, 100);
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
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#0e3b2c] text-[#ffffff]"
          aria-hidden="true"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col items-center gap-6"
          >
            <div className="flex items-center gap-3.5">
              <LexiMascot variant="light" mood="happy" className="h-10 w-10" />
              <span className="text-2xl font-bold tracking-[0.2em] uppercase text-[#ffffff]">
                LEXIFLOW
              </span>
            </div>

            <div className="relative h-1 w-48 overflow-hidden rounded-full bg-white/15">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#bef264] transition-none"
                style={{ width: `${progress}%` }}
              />
            </div>

            <span className="tabular-nums text-xs font-medium tracking-[0.2em] text-white/65">
              {progress}%
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
