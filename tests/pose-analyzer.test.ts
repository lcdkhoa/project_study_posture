import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSinglePose,
  sortStudentsLeftToRight,
  calculateIntrinsicNeckRatio,
} from '../src/modules/vision/services/pose-analyzer.ts';
import type { NormalizedLandmark } from '../src/modules/vision/types/vision.types.ts';

// Helper to generate a dummy landmark array of length 33
function createDummyLandmarks(overrides: Record<number, Partial<NormalizedLandmark>> = {}): NormalizedLandmark[] {
  const list: NormalizedLandmark[] = [];
  for (let i = 0; i < 33; i++) {
    list.push({
      x: 0.5,
      y: 0.5,
      z: 0,
      visibility: 0.9,
      ...(overrides[i] || {}),
    });
  }
  return list;
}

test('analyzeSinglePose calculates shoulder width and tilt angle accurately', () => {
  // Horizontal shoulders at y = 0.5, left x = 0.7, right x = 0.3
  const landmarks = createDummyLandmarks({
    0: { x: 0.5, y: 0.25 }, // Nose
    11: { x: 0.7, y: 0.5, visibility: 0.95 }, // Left shoulder
    12: { x: 0.3, y: 0.5, visibility: 0.95 }, // Right shoulder
  });

  const result = analyzeSinglePose(landmarks);
  assert.ok(result);
  assert.equal(Math.round(result.shoulderWidth * 100) / 100, 0.4);
  assert.equal(Math.round(result.shoulderAngleDeg), 0);
  assert.equal(result.neckVerticalRatio, (0.5 - 0.25) / 0.4);
});

test('analyzeSinglePose detects shoulder tilt', () => {
  // Left shoulder at (0.6, 0.45), Right shoulder at (0.3, 0.55) -> dy = 0.1, dx = 0.3
  const landmarks = createDummyLandmarks({
    0: { x: 0.45, y: 0.3 },
    11: { x: 0.6, y: 0.45, visibility: 0.95 },
    12: { x: 0.3, y: 0.55, visibility: 0.95 },
  });

  const result = analyzeSinglePose(landmarks);
  assert.ok(result);
  const expectedAngle = Math.atan2(0.1, 0.3) * (180 / Math.PI);
  assert.equal(Math.round(result.shoulderAngleDeg * 10) / 10, Math.round(expectedAngle * 10) / 10);
});

test('analyzeSinglePose returns null for low visibility or tiny shoulders', () => {
  // Low visibility
  const lowVis = createDummyLandmarks({
    11: { x: 0.6, y: 0.5, visibility: 0.2 },
    12: { x: 0.4, y: 0.5, visibility: 0.9 },
  });
  assert.equal(analyzeSinglePose(lowVis), null);

  // Tiny width (< 0.04)
  const tinyWidth = createDummyLandmarks({
    11: { x: 0.51, y: 0.5, visibility: 0.9 },
    12: { x: 0.50, y: 0.5, visibility: 0.9 },
  });
  assert.equal(analyzeSinglePose(tinyWidth), null);
});

test('calculateIntrinsicNeckRatio scales with head-shoulder distance and shoulder width', () => {
  assert.equal(calculateIntrinsicNeckRatio(0.2, 0.4), 0.5);
  assert.equal(calculateIntrinsicNeckRatio(0.1, 0.4), 0.25);
  assert.equal(calculateIntrinsicNeckRatio(0.2, 0), 0); // Zero division guard
});

test('sortStudentsLeftToRight sorts correctly in normal and mirrored modes', () => {
  const p1 = {
    landmarks: createDummyLandmarks(),
    metrics: { shoulderWidth: 0.3, shoulderAngleDeg: 0, neckVerticalRatio: 0.5, centerX: 0.2, box: { minX: 0.1, maxX: 0.3, minY: 0.1, maxY: 0.8 } },
    isViolating: false,
    label: 'HS 1',
  };
  const p2 = {
    landmarks: createDummyLandmarks(),
    metrics: { shoulderWidth: 0.3, shoulderAngleDeg: 0, neckVerticalRatio: 0.5, centerX: 0.8, box: { minX: 0.7, maxX: 0.9, minY: 0.1, maxY: 0.8 } },
    isViolating: false,
    label: 'HS 2',
  };

  // Normal mode: centerX 0.2 is left of 0.8
  const sortedNormal = sortStudentsLeftToRight([p2, p1], false);
  assert.equal(sortedNormal[0].metrics.centerX, 0.2);
  assert.equal(sortedNormal[1].metrics.centerX, 0.8);

  // Mirrored mode: inverted (1 - centerX), so 0.8 becomes 0.2 (leftmost on mirrored screen)
  const sortedMirrored = sortStudentsLeftToRight([p1, p2], true);
  assert.equal(sortedMirrored[0].metrics.centerX, 0.8);
  assert.equal(sortedMirrored[1].metrics.centerX, 0.2);
});

test('signed shoulder tilt is positive when the left shoulder is lower', async () => {
  const { signedTiltDegrees } = await import('../src/lib/math-utils.ts');
  assert.ok(signedTiltDegrees(0.6, 0.55, 0.4, 0.5) > 0);
  assert.ok(signedTiltDegrees(0.6, 0.5, 0.4, 0.55) < 0);
  assert.equal(Math.round(signedTiltDegrees(0.6, 0.5, 0.4, 0.5)), 0);
});
