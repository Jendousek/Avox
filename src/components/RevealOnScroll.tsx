import React, { useEffect, useRef, useState } from 'react';

interface RevealOnScrollProps {
  children: React.ReactNode;
  index?: number;
  staggerMs?: number;
  className?: string;
}

/**
 * GPU-composited IntersectionObserver scroll-reveal wrapper.
 * Animates strictly opacity + 12px vertical rise once when scrolled into view,
 * staggered by 60ms per element, and respects prefers-reduced-motion.
 */
export const RevealOnScroll: React.FC<RevealOnScrollProps> = ({
  children,
  index = 0,
  staggerMs = 60,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return typeof IntersectionObserver === 'undefined';
  });

  useEffect(() => {
    if (revealed) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [revealed]);

  const delay = Math.min(360, Math.max(0, index) * staggerMs);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: revealed ? 1 : 0,
        transform: revealed ? 'translate3d(0, 0, 0)' : 'translate3d(0, 12px, 0)',
        transition: `opacity 520ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms, transform 560ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms`,
        willChange: revealed ? 'auto' : 'transform, opacity',
      }}
    >
      {children}
    </div>
  );
};
