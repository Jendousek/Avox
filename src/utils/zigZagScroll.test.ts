import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHorizontalTrackProgress,
  computeScrollYForHorizontalPanel,
  isHighSpeedScrollBurst,
  resolveActiveLandingStage,
} from './zigZagScroll';

test('computeHorizontalTrackProgress maps downward scroll to 0 -> -maxTx for ltr runway', () => {
  const start = computeHorizontalTrackProgress({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 1000,
    maxTranslatePx: 2400,
    direction: 'ltr',
  });
  assert.equal(start.progress, 0);
  assert.equal(start.translateX, 0);

  const mid = computeHorizontalTrackProgress({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 2000,
    maxTranslatePx: 2400,
    direction: 'ltr',
  });
  assert.equal(mid.progress, 0.5);
  assert.equal(mid.translateX, -1200);

  const end = computeHorizontalTrackProgress({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 3200,
    maxTranslatePx: 2400,
    direction: 'ltr',
  });
  assert.equal(end.progress, 1);
  assert.equal(end.translateX, -2400);
});

test('computeHorizontalTrackProgress maps downward scroll to -maxTx -> 0 for reverse rtl runway', () => {
  const start = computeHorizontalTrackProgress({
    sectionTopDoc: 4000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 4000,
    maxTranslatePx: 2400,
    direction: 'rtl',
  });
  assert.equal(start.progress, 0);
  assert.equal(start.translateX, -2400);

  const quarter = computeHorizontalTrackProgress({
    sectionTopDoc: 4000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 4500,
    maxTranslatePx: 2400,
    direction: 'rtl',
  });
  assert.equal(quarter.progress, 0.25);
  assert.equal(quarter.translateX, -1800);

  const end = computeHorizontalTrackProgress({
    sectionTopDoc: 4000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    scrollY: 6000,
    maxTranslatePx: 2400,
    direction: 'rtl',
  });
  assert.equal(end.progress, 1);
  assert.equal(end.translateX, 0);
});

test('computeScrollYForHorizontalPanel computes exact scroll offsets for focus & stage jumps', () => {
  const y0 = computeScrollYForHorizontalPanel({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    panelIndex: 0,
    totalPanels: 3,
    direction: 'ltr',
  });
  const y1 = computeScrollYForHorizontalPanel({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    panelIndex: 1,
    totalPanels: 3,
    direction: 'ltr',
  });
  const y2 = computeScrollYForHorizontalPanel({
    sectionTopDoc: 1000,
    sectionHeight: 3000,
    viewportHeight: 1000,
    panelIndex: 2,
    totalPanels: 3,
    direction: 'ltr',
  });

  assert.equal(y0, 1000);
  assert.equal(y1, 2000);
  assert.equal(y2, 3000);
});

test('resolveActiveLandingStage tracks all 5 zig-zag sections cleanly', () => {
  const anchors = [
    { id: 'hero' as const, topDoc: 0, height: 900 },
    { id: 'track-a' as const, topDoc: 900, height: 2700 },
    { id: 'live' as const, topDoc: 3600, height: 900 },
    { id: 'track-b' as const, topDoc: 4500, height: 2700 },
    { id: 'finale' as const, topDoc: 7200, height: 900 },
  ];

  assert.equal(resolveActiveLandingStage({ scrollY: 0, viewportHeight: 900, anchors }), 'hero');
  assert.equal(resolveActiveLandingStage({ scrollY: 1200, viewportHeight: 900, anchors }), 'track-a');
  assert.equal(resolveActiveLandingStage({ scrollY: 3600, viewportHeight: 900, anchors }), 'live');
  assert.equal(resolveActiveLandingStage({ scrollY: 5000, viewportHeight: 900, anchors }), 'track-b');
  assert.equal(resolveActiveLandingStage({ scrollY: 7300, viewportHeight: 900, anchors }), 'finale');
});

test('isHighSpeedScrollBurst triggers only on fast scroll bursts', () => {
  assert.equal(isHighSpeedScrollBurst({ deltaPx: 20, deltaMs: 16 }), false);
  assert.equal(isHighSpeedScrollBurst({ deltaPx: 140, deltaMs: 16 }), true);
  assert.equal(isHighSpeedScrollBurst({ deltaPx: 140, deltaMs: 0 }), false);
});
