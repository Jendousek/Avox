import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeClampedScrollTargetY,
  computeResponsiveScrollDuration,
  easeInOutCubic,
} from './smoothScroll';

test('easeInOutCubic starts at 0, crosses 0.5 at midpoint, and ends at 1', () => {
  assert.equal(easeInOutCubic(-0.2), 0);
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.equal(easeInOutCubic(1.5), 1);
  assert.ok(easeInOutCubic(0.25) < 0.25);
  assert.ok(easeInOutCubic(0.75) > 0.75);
});

test('computeResponsiveScrollDuration scales smoothly within 420-780ms bounds', () => {
  assert.equal(computeResponsiveScrollDuration(0), 0);
  assert.equal(computeResponsiveScrollDuration(1), 0);
  assert.equal(computeResponsiveScrollDuration(50), 420);
  assert.equal(computeResponsiveScrollDuration(800), 600);
  assert.equal(computeResponsiveScrollDuration(3000), 780);
});

test('computeClampedScrollTargetY offsets sticky header height and clamps to document bounds', () => {
  const target = computeClampedScrollTargetY({
    currentScrollY: 120,
    elementTopViewport: 700,
    headerOffsetPx: 80,
    scrollHeight: 2400,
    viewportHeight: 800,
  });
  assert.equal(target, 740);

  const clampedTop = computeClampedScrollTargetY({
    currentScrollY: 0,
    elementTopViewport: 20,
    headerOffsetPx: 80,
    scrollHeight: 2400,
    viewportHeight: 800,
  });
  assert.equal(clampedTop, 0);

  const clampedBottom = computeClampedScrollTargetY({
    currentScrollY: 1000,
    elementTopViewport: 1100,
    headerOffsetPx: 80,
    scrollHeight: 2400,
    viewportHeight: 800,
  });
  assert.equal(clampedBottom, 1600);
});
