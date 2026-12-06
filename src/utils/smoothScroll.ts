export interface SmoothScrollOptions {
  durationMs?: number;
  extraGapPx?: number;
  ignoreStickyHeader?: boolean;
  onComplete?: () => void;
}

let activeRafId: number | null = null;
let cleanupInterruption: (() => void) | null = null;
let activeTargetY: number | null = null;

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

export function computeResponsiveScrollDuration(distancePx: number): number {
  const abs = Math.abs(distancePx);
  if (abs < 2) return 0;
  return Math.round(Math.max(420, Math.min(780, abs * 0.45 + 240)));
}

export function computeClampedScrollTargetY(params: {
  currentScrollY: number;
  elementTopViewport: number;
  headerOffsetPx: number;
  scrollHeight: number;
  viewportHeight: number;
}): number {
  const maxScroll = Math.max(0, params.scrollHeight - params.viewportHeight);
  const rawTarget =
    params.currentScrollY + params.elementTopViewport - params.headerOffsetPx;
  return Math.max(0, Math.min(Math.round(rawTarget), maxScroll));
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function measureStickyHeaderOffset(extraGapPx = 16): number {
  if (typeof document === 'undefined') return extraGapPx;
  const stickyHeader = document.querySelector<HTMLElement>(
    'header[data-sticky-header="true"]'
  );
  if (!stickyHeader) return extraGapPx;
  const rect = stickyHeader.getBoundingClientRect();
  return Math.max(0, Math.ceil(rect.height)) + extraGapPx;
}

export function cancelSmoothScroll(): void {
  if (activeRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  activeTargetY = null;
  if (cleanupInterruption) {
    cleanupInterruption();
    cleanupInterruption = null;
  }
}

export function getActiveSmoothScrollTarget(): number | null {
  return activeTargetY;
}

export function smoothScrollToY(
  targetY: number,
  options?: Pick<SmoothScrollOptions, 'durationMs' | 'onComplete'>
): void {
  if (typeof window === 'undefined') return;
  cancelSmoothScroll();

  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight
  );
  const destination = Math.max(0, Math.min(Math.round(targetY), maxScroll));
  const startY = window.scrollY;
  const delta = destination - startY;

  if (prefersReducedMotion() || Math.abs(delta) < 2) {
    window.scrollTo({ top: destination, behavior: 'auto' });
    options?.onComplete?.();
    return;
  }

  const duration =
    options?.durationMs ?? computeResponsiveScrollDuration(delta);
  const startTime = performance.now();
  activeTargetY = destination;

  const abortOnUserInput = () => {
    cancelSmoothScroll();
  };

  const abortOnKey = (e: KeyboardEvent) => {
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'PageUp' ||
      e.key === 'PageDown' ||
      e.key === 'Home' ||
      e.key === 'End' ||
      e.key === ' '
    ) {
      cancelSmoothScroll();
    }
  };

  window.addEventListener('wheel', abortOnUserInput, { passive: true });
  window.addEventListener('touchstart', abortOnUserInput, { passive: true });
  window.addEventListener('keydown', abortOnKey, { passive: true });

  cleanupInterruption = () => {
    window.removeEventListener('wheel', abortOnUserInput);
    window.removeEventListener('touchstart', abortOnUserInput);
    window.removeEventListener('keydown', abortOnKey);
  };

  const step = (now: number) => {
    if (activeRafId === null) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const eased = easeInOutCubic(progress);
    const nextY = startY + delta * eased;

    window.scrollTo({ top: nextY, behavior: 'auto' });

    if (progress < 1) {
      activeRafId = window.requestAnimationFrame(step);
    } else {
      window.scrollTo({ top: destination, behavior: 'auto' });
      cancelSmoothScroll();
      options?.onComplete?.();
    }
  };

  activeRafId = window.requestAnimationFrame(step);
}

export function smoothScrollToTop(
  options?: Pick<SmoothScrollOptions, 'durationMs' | 'onComplete'>
): void {
  smoothScrollToY(0, options);
}

export function smoothScrollToElement(
  element: HTMLElement | null | undefined,
  options?: SmoothScrollOptions
): boolean {
  if (typeof window === 'undefined' || !element) return false;
  const headerOffsetPx = options?.ignoreStickyHeader
    ? (options?.extraGapPx ?? 16)
    : measureStickyHeaderOffset(options?.extraGapPx ?? 16);

  const destination = computeClampedScrollTargetY({
    currentScrollY: window.scrollY,
    elementTopViewport: element.getBoundingClientRect().top,
    headerOffsetPx,
    scrollHeight: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
  });

  smoothScrollToY(destination, {
    durationMs: options?.durationMs,
    onComplete: options?.onComplete,
  });
  return true;
}

export function smoothScrollToId(
  elementId: string,
  options?: SmoothScrollOptions
): boolean {
  if (typeof document === 'undefined') return false;
  const cleanId = elementId.startsWith('#') ? elementId.slice(1) : elementId;
  return smoothScrollToElement(document.getElementById(cleanId), options);
}
