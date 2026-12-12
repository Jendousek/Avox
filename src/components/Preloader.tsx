import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AvoxLogo } from './AvoxLogo';

interface PreloaderProps {
  visible: boolean;
  targetSelector?: string;
  onRevealStart?: () => void;
  onFinish: () => void;
}

const CURTAIN_EASE = [0.76, 0, 0.24, 1] as const;
const SPRING_EASE = [0.16, 1, 0.3, 1] as const;

export const Preloader: React.FC<PreloaderProps> = ({
  visible,
  targetSelector = '[data-testid="landing-logo-mark"]',
  onRevealStart,
  onFinish,
}) => {
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'revealing'>('loading');
  const [morphDelta, setMorphDelta] = useState<{
    dx: number;
    dy: number;
    scale: number;
  } | null>(null);

  const logoWrapRef = useRef<HTMLDivElement>(null);
  const onRevealStartRef = useRef(onRevealStart);
  const onFinishRef = useRef(onFinish);
  onRevealStartRef.current = onRevealStart;
  onFinishRef.current = onFinish;

  useEffect(() => {
    if (!visible) return;
    let rafId = 0;
    let finishTimer = 0;
    const duration = 1280;
    const start = performance.now();

    const easeOutExpo = (t: number) =>
      t === 1 ? 1 : 1 - Math.pow(2, -10 * t);

    const tick = (now: number) => {
      const elapsed = Math.max(0, Math.min(1, (now - start) / duration));
      const nextPct = Math.max(0, Math.min(100, Math.round(easeOutExpo(elapsed) * 100)));
      setProgress(nextPct);

      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        // Measure exact landing header monogram position so logo morphs cleanly into resting spot
        const sourceRect = logoWrapRef.current?.getBoundingClientRect();
        const targetEl = document.querySelector<HTMLElement>(targetSelector);
        const targetRect = targetEl?.getBoundingClientRect();

        if (
          sourceRect &&
          targetRect &&
          sourceRect.width > 0 &&
          targetRect.width > 0
        ) {
          const srcCx = sourceRect.left + sourceRect.width / 2;
          const srcCy = sourceRect.top + sourceRect.height / 2;
          const dstCx = targetRect.left + targetRect.width / 2;
          const dstCy = targetRect.top + targetRect.height / 2;
          setMorphDelta({
            dx: dstCx - srcCx,
            dy: dstCy - srcCy,
            scale: targetRect.width / sourceRect.width,
          });
        } else {
          setMorphDelta({ dx: 0, dy: -24, scale: 0.4 });
        }

        setPhase('revealing');
        onRevealStartRef.current?.();
        finishTimer = window.setTimeout(() => {
          onFinishRef.current();
        }, 620);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, [visible, targetSelector]);

  if (!visible) return null;

  const formattedCount = String(progress).padStart(2, '0');

  return (
    <div
      data-testid="avox-preloader"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[200] h-[100dvh] w-screen overflow-hidden"
    >
      {/* Deep forest emerald curtain surface that executes smooth upward wipe */}
      <motion.div
        initial={{ y: '0%' }}
        animate={phase === 'revealing' ? { y: '-100%' } : { y: '0%' }}
        transition={{ duration: 0.62, ease: CURTAIN_EASE }}
        className="absolute inset-0 bg-[#0d2b22]"
      />

      {/* Centered AV+O monogram that draws in, then morphs/scales directly into top-left header */}
      <div className="relative z-10 flex h-full w-full flex-col items-center justify-center">
        <motion.div
          ref={logoWrapRef}
          initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          animate={
            phase === 'revealing' && morphDelta
              ? {
                  x: morphDelta.dx,
                  y: morphDelta.dy,
                  scale: morphDelta.scale,
                  opacity: [1, 1, 0],
                }
              : { x: 0, y: 0, scale: 1, opacity: 1 }
          }
          transition={
            phase === 'revealing'
              ? {
                  duration: 0.58,
                  ease: CURTAIN_EASE,
                  opacity: { duration: 0.58, times: [0, 0.84, 1] },
                }
              : { duration: 0.3, ease: SPRING_EASE }
          }
          className="flex h-20 w-20 items-center justify-center sm:h-24 sm:w-24"
        >
          <AvoxLogo
            variant="light"
            animateEntrance
            className="h-full w-full"
          />
        </motion.div>

        {/* Minimal 1.5px lime-chartreuse hairline progress bar */}
        <motion.div
          animate={{ opacity: phase === 'revealing' ? 0 : 1 }}
          transition={{ duration: 0.2, ease: SPRING_EASE }}
          className="mt-8 w-36 sm:w-44"
        >
          <div className="h-[1.5px] w-full overflow-hidden bg-white/15">
            <div
              className="h-full w-full origin-left bg-[#b8e946] will-change-transform"
              style={{
                transform: `scaleX(${Math.max(0.02, progress / 100)})`,
              }}
            />
          </div>
        </motion.div>
      </div>

      {/* Quiet corner monospace counter: 00 — 100 */}
      <motion.div
        animate={{ opacity: phase === 'revealing' ? 0 : 1 }}
        transition={{ duration: 0.2, ease: SPRING_EASE }}
        className="font-mono-meta fixed bottom-6 right-6 z-10 flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-[#f5f7f5]/75 sm:bottom-10 sm:right-10"
      >
        <span>{formattedCount}</span>
        <span aria-hidden="true" className="text-[#f5f7f5]/35">
          —
        </span>
        <span className="text-[#7ce8a8]/70">100</span>
      </motion.div>
    </div>
  );
};
