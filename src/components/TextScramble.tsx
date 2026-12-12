import React, { useCallback, useEffect, useRef, useState } from 'react';

interface TextScrambleProps {
  text: string;
  className?: string;
  trigger?: boolean;
  durationMs?: number;
  delayMs?: number;
  scrambleOnHover?: boolean;
  hoverDurationMs?: number;
  hovered?: boolean;
}

const UPPER_GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const LOWER_GLYPHS = 'abcdefghijkmnopqrstuvwxyz';
const DIGIT_GLYPHS = '0123456789/+';

function pickGlyphForChar(ch: string): string {
  if (/[\s\n.,!?:;·—\-–()'"„“&]/.test(ch)) {
    return ch;
  }
  if (/[0-9]/.test(ch)) {
    return DIGIT_GLYPHS[Math.floor(Math.random() * DIGIT_GLYPHS.length)];
  }
  if (ch === ch.toUpperCase() && ch !== ch.toLowerCase()) {
    return UPPER_GLYPHS[Math.floor(Math.random() * UPPER_GLYPHS.length)];
  }
  return LOWER_GLYPHS[Math.floor(Math.random() * LOWER_GLYPHS.length)];
}

function buildScrambledFrame(target: string, progress: number): string {
  const len = target.length;
  if (len === 0) return '';
  let out = '';
  for (let i = 0; i < len; i++) {
    const ch = target[i];
    if (/[\s\n.,!?:;·—\-–()'"„“&]/.test(ch)) {
      out += ch;
      continue;
    }
    // Stagger settle left-to-right across the string
    const settlePoint = 0.22 + (i / Math.max(1, len - 1)) * 0.78;
    if (progress >= settlePoint) {
      out += ch;
    } else {
      out += pickGlyphForChar(ch);
    }
  }
  return out;
}

export const TextScramble: React.FC<TextScrambleProps> = ({
  text,
  className = '',
  trigger = true,
  durationMs = 800,
  delayMs = 0,
  scrambleOnHover = false,
  hoverDurationMs = 250,
  hovered = false,
}) => {
  const [displayText, setDisplayText] = useState(text);
  const rafRef = useRef<number>(0);
  const timerRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const hasPlayedRevealRef = useRef<boolean>(false);
  const prevHoveredRef = useRef<boolean>(false);
  const prevTextRef = useRef<string>(text);

  const prefersReducedMotion = useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const stopAnimation = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
  }, []);

  const runScramble = useCallback(
    (targetText: string, duration: number, delay = 0) => {
      stopAnimation();
      if (prefersReducedMotion() || !targetText) {
        setDisplayText(targetText);
        return;
      }

      const startCycle = () => {
        const start = performance.now();
        lastFrameRef.current = 0;

        const tick = (now: number) => {
          const elapsed = now - start;
          const progress = Math.max(0, Math.min(1, elapsed / duration));

          // Update glyph noise at ~28fps for crisp editorial cadence without flicker
          if (now - lastFrameRef.current >= 32 || progress >= 1) {
            lastFrameRef.current = now;
            setDisplayText(
              progress >= 1 ? targetText : buildScrambledFrame(targetText, progress)
            );
          }

          if (progress < 1) {
            rafRef.current = window.requestAnimationFrame(tick);
          } else {
            rafRef.current = 0;
            setDisplayText(targetText);
          }
        };

        rafRef.current = window.requestAnimationFrame(tick);
      };

      if (delay > 0) {
        timerRef.current = window.setTimeout(startCycle, delay);
      } else {
        startCycle();
      }
    },
    [prefersReducedMotion, stopAnimation]
  );

  // Sync when language switches or text changes
  useEffect(() => {
    if (prevTextRef.current !== text) {
      prevTextRef.current = text;
      if (trigger) {
        runScramble(text, Math.min(durationMs, 520), 0);
      } else {
        setDisplayText(text);
      }
    }
  }, [durationMs, runScramble, text, trigger]);

  // Initial reveal decode once `trigger` becomes true
  useEffect(() => {
    if (!trigger) {
      setDisplayText(text);
      return;
    }
    if (!hasPlayedRevealRef.current) {
      hasPlayedRevealRef.current = true;
      runScramble(text, durationMs, delayMs);
    }
  }, [delayMs, durationMs, runScramble, text, trigger]);

  // External hover state trigger (for parent buttons/links)
  useEffect(() => {
    if (hovered && !prevHoveredRef.current) {
      runScramble(text, hoverDurationMs, 0);
    }
    prevHoveredRef.current = hovered;
  }, [hoverDurationMs, hovered, runScramble, text]);

  useEffect(() => {
    return () => stopAnimation();
  }, [stopAnimation]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!scrambleOnHover) return;
    if (e.pointerType === 'touch') return;
    runScramble(text, hoverDurationMs, 0);
  };

  return (
    <span
      onPointerEnter={handlePointerEnter}
      className={`relative inline-grid align-baseline ${className}`}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1 select-none">
        {text}
      </span>
      <span aria-hidden="true" className="col-start-1 row-start-1">
        {displayText}
      </span>
    </span>
  );
};
