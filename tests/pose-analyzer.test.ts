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

test('angles use true pixel geometry: x is scaled by the image aspect ratio', () => {
  // dy = 0.1, dx = 0.3 in normalized units of a 16:9 frame -> real slope 0.1 / (0.3 * 16/9)
  const landmarks = createDummyLandmarks({
    0: { x: 0.45, y: 0.3 },
    11: { x: 0.6, y: 0.45, visibility: 0.95 },
    12: { x: 0.3, y: 0.55, visibility: 0.95 },
  });
  const aspect = 16 / 9;
  const result = analyzeSinglePose(landmarks, aspect);
  assert.ok(result);
  const expected = Math.atan2(0.1, 0.3 * aspect) * (180 / Math.PI);
  assert.ok(Math.abs(result.shoulderAngleDeg - expected) < 1e-9);
  // Shoulder width is still reported as a fraction of the image width
  assert.ok(Math.abs(result.shoulderWidth - Math.hypot(0.3 * aspect, 0.1) / aspect) < 1e-9);
});

test('head side bend is measured from the ear-to-ear line', () => {
  const landmarks = createDummyLandmarks({
    0: { x: 0.5, y: 0.25 },
    7: { x: 0.6, y: 0.3, visibility: 0.9 }, // left ear lower
    8: { x: 0.4, y: 0.2, visibility: 0.9 },
    11: { x: 0.7, y: 0.5, visibility: 0.95 },
    12: { x: 0.3, y: 0.5, visibility: 0.95 },
  });
  const result = analyzeSinglePose(landmarks);
  assert.ok(result?.headTiltSignedDeg !== undefined);
  assert.ok(Math.abs(result.headTiltSignedDeg - Math.atan2(0.1, 0.2) * (180 / Math.PI)) < 1e-9);

  const hiddenEars = createDummyLandmarks({
    7: { visibility: 0.1 },
    11: { x: 0.7, y: 0.5 },
    12: { x: 0.3, y: 0.5 },
  });
  assert.equal(analyzeSinglePose(hiddenEars)?.headTiltSignedDeg, undefined);
});

test('side view: neck and trunk angles from the vertical, signed towards where the student faces', async () => {
  const { analyzeSideView } = await import('../src/modules/vision/services/pose-analyzer.ts');
  // Student faces +x (nose ahead of the ear). Hip below shoulder, shoulder slightly forward.
  const facingRight = createDummyLandmarks({
    0: { x: 0.58, y: 0.2 },
    7: { x: 0.55, y: 0.22, visibility: 0.9 },
    11: { x: 0.5, y: 0.4, visibility: 0.9 },
    23: { x: 0.45, y: 0.8, visibility: 0.9 },
    8: { visibility: 0.1 },
    12: { visibility: 0.1 },
    24: { visibility: 0.1 },
  });
  const side = analyzeSideView(facingRight);
  assert.ok(side);
  assert.equal(side.facing, 1);
  assert.ok(Math.abs(side.neckAngleDeg - Math.atan2(0.05, 0.18) * (180 / Math.PI)) < 1e-9);
  assert.ok(Math.abs(side.trunkAngleDeg - Math.atan2(0.05, 0.4) * (180 / Math.PI)) < 1e-9);

  // Mirror image (student faces -x): same angles
  const mirrored = facingRight.map((p) => ({ ...p, x: 1 - p.x }));
  const sideMirrored = analyzeSideView(mirrored);
  assert.ok(sideMirrored);
  assert.equal(sideMirrored.facing, -1);
  assert.ok(Math.abs(sideMirrored.neckAngleDeg - side.neckAngleDeg) < 1e-9);
  assert.ok(Math.abs(sideMirrored.trunkAngleDeg - side.trunkAngleDeg) < 1e-9);
});

test('side view: a profile is measurable even when the far shoulder is hidden', () => {
  const profile = createDummyLandmarks({
    0: { x: 0.58, y: 0.2 },
    7: { x: 0.55, y: 0.22, visibility: 0.9 },
    11: { x: 0.5, y: 0.4, visibility: 0.9 },
    12: { x: 0.5, y: 0.41, visibility: 0.2 },
    23: { x: 0.45, y: 0.8, visibility: 0.9 },
  });
  const result = analyzeSinglePose(profile);
  assert.ok(result?.side);

  // Hip not visible: no side metrics
  const noHip = createDummyLandmarks({
    7: { x: 0.55, y: 0.22 },
    11: { x: 0.5, y: 0.4 },
    23: { visibility: 0.1 },
    24: { visibility: 0.1 },
  });
  assert.equal(analyzeSinglePose(noHip)?.side, undefined);
});

test('profile-only pose is flagged as missing a shoulder', () => {
  const profile = createDummyLandmarks({
    0: { x: 0.58, y: 0.2 },
    7: { x: 0.55, y: 0.22, visibility: 0.9 },
    11: { x: 0.5, y: 0.4, visibility: 0.9 },
    12: { x: 0.5, y: 0.41, visibility: 0.2 },
    23: { x: 0.45, y: 0.8, visibility: 0.9 },
  });
  assert.equal(analyzeSinglePose(profile)?.hasBothShoulders, false);
});
