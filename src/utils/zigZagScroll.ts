export type HorizontalDirection = 'ltr' | 'rtl';

export interface HorizontalTrackMetrics {
  progress: number;
  translateX: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes normalized progress [0..1] and GPU translateX (px) for a pinned horizontal runway.
 * - direction 'ltr': scrolling down translates the track from 0 -> -maxTranslatePx (reveals panels right-to-left).
 * - direction 'rtl': scrolling down translates the track from -maxTranslatePx -> 0 (reveals panels left-to-right).
 */
export function computeHorizontalTrackProgress(params: {
  sectionTopDoc: number;
  sectionHeight: number;
  viewportHeight: number;
  scrollY: number;
  maxTranslatePx: number;
  direction: HorizontalDirection;
}): HorizontalTrackMetrics {
  const runwayScrollable = Math.max(1, params.sectionHeight - params.viewportHeight);
  const progress = clamp01((params.scrollY - params.sectionTopDoc) / runwayScrollable);
  const maxTx = Math.max(0, params.maxTranslatePx);

  const translateX =
    params.direction === 'ltr'
      ? -progress * maxTx
      : -(1 - progress) * maxTx;

  return {
    progress,
    translateX: Math.abs(translateX) < 0.01 ? 0 : translateX,
  };
}

/**
 * Computes the vertical scrollY position needed to bring a given panel index cleanly into view
 * inside a pinned horizontal runway.
 */
export function computeScrollYForHorizontalPanel(params: {
  sectionTopDoc: number;
  sectionHeight: number;
  viewportHeight: number;
  panelIndex: number;
  totalPanels: number;
  direction: HorizontalDirection;
}): number {
  const runwayScrollable = Math.max(0, params.sectionHeight - params.viewportHeight);
  const maxIndex = Math.max(1, params.totalPanels - 1);
  const clampedIndex = Math.max(0, Math.min(maxIndex, params.panelIndex));
  const logicalProgress = clampedIndex / maxIndex;

  // In 'rtl' mode, DOM panels are ordered [last..first] so logical panel 0 sits at progress 0 (-maxTx)
  // and logical panel N-1 sits at progress 1 (0). Either way logicalProgress maps linearly!
  return Math.round(params.sectionTopDoc + logicalProgress * runwayScrollable);
}

export type LandingStageId = 'hero' | 'track-a' | 'live' | 'track-b' | 'finale';

export function resolveActiveLandingStage(params: {
  scrollY: number;
  viewportHeight: number;
  anchors: Array<{ id: LandingStageId; topDoc: number; height: number }>;
}): LandingStageId {
  const probeY = params.scrollY + params.viewportHeight * 0.35;
  let current: LandingStageId = 'hero';

  for (const anchor of params.anchors) {
    if (probeY >= anchor.topDoc) {
      current = anchor.id;
    }
  }
  return current;
}

export function isHighSpeedScrollBurst(params: {
  deltaPx: number;
  deltaMs: number;
  minSpeedPxPerMs?: number;
}): boolean {
  if (params.deltaMs <= 0) return false;
  const speed = Math.abs(params.deltaPx) / params.deltaMs;
  return speed >= (params.minSpeedPxPerMs ?? 3.6);
}
