import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rulaNeckScore,
  exceedsAbove,
  exceedsBelow,
  DEFAULT_THRESHOLDS,
  THRESHOLD_SOURCES,
  CALIBRATION_SOURCES,
  getRulaNeckLabel,
  getThresholdSourceNote,
} from '../src/modules/posture/services/posture-science.ts';
import { DEFAULT_CALIBRATION_CONFIG } from '../src/modules/posture/services/calibration-guide.ts';
import {
  irisDiameterPx,
  distanceCmFromIris,
  focalLengthFromFov,
  focalLengthFromKnownDistance,
  distanceCmFromScale,
} from '../src/modules/vision/services/iris-distance.ts';
import { smoothMetrics, emaAlpha } from '../src/modules/vision/services/metric-smoother.ts';
import type { PoseMetrics } from '../src/modules/vision/types/vision.types.ts';

test('RULA neck bands: 0-10 = 1, 10-20 = 2, > 20 = 3, extension = 4', () => {
  assert.equal(rulaNeckScore(0), 1);
  assert.equal(rulaNeckScore(10), 1);
  assert.equal(rulaNeckScore(10.5), 2);
  assert.equal(rulaNeckScore(20), 2);
  assert.equal(rulaNeckScore(21), 3);
  assert.equal(rulaNeckScore(-3), 1); // within the noise margin
  assert.equal(rulaNeckScore(-8), 4);
});

test('every threshold documents its basis', () => {
  for (const key of Object.keys(DEFAULT_THRESHOLDS)) {
    const source = THRESHOLD_SOURCES[key as keyof typeof DEFAULT_THRESHOLDS];
    assert.ok(source, `missing source for ${key}`);
    assert.ok(source.note.length > 10);
  }
  assert.equal(THRESHOLD_SOURCES.maxNeckFlexionDeg.basis, 'standard');
  assert.equal(THRESHOLD_SOURCES.minHeadHeightPct.basis, 'engineering');
});

test('every calibration limit documents its basis as an engineering choice', () => {
  const keys = Object.keys(CALIBRATION_SOURCES) as (keyof typeof CALIBRATION_SOURCES)[];
  assert.deepEqual(
    [...keys].sort(),
    ['countdownSeconds', 'maxRollDeg', 'maxUprightNeckDeg', 'maxUprightTrunkDeg'],
  );
  for (const key of keys) {
    assert.ok(Number.isFinite(DEFAULT_CALIBRATION_CONFIG[key]), `${key} is a calibration config value`);
    assert.equal(CALIBRATION_SOURCES[key].basis, 'engineering');
    assert.ok(CALIBRATION_SOURCES[key].note.includes('Ngưỡng kỹ thuật'), key);
  }
  // The side-view angle is not RULA's head-on-trunk flexion and must say so
  assert.ok(CALIBRATION_SOURCES.maxUprightNeckDeg.note.includes('KHÔNG phải'));
});

test('hysteresis helpers', () => {
  assert.equal(exceedsAbove(9, 8, false, 2), true);
  assert.equal(exceedsAbove(7, 8, false, 2), false);
  assert.equal(exceedsAbove(7, 8, true, 2), true);
  assert.equal(exceedsBelow(48, 50, false, 3), true);
  assert.equal(exceedsBelow(52, 50, true, 3), true);
  assert.equal(exceedsBelow(54, 50, true, 3), false);
});

test('iris distance: pinhole model round trip', () => {
  // A 60 deg webcam, 1280 px wide
  const f = focalLengthFromFov(1280, 60);
  assert.ok(Math.abs(f - 640 / Math.tan(Math.PI / 6)) < 1e-9);

  // Iris of 11.7 mm seen at 50 cm covers f * 1.17 / 50 px
  const irisPx = (f * 1.17) / 50;
  assert.ok(Math.abs(distanceCmFromIris(irisPx, f) - 50) < 1e-9);

  // A ruler measurement recovers the focal length
  assert.ok(Math.abs(focalLengthFromKnownDistance(irisPx, 50) - f) < 1e-6);

  // Image size is inversely proportional to distance
  assert.equal(distanceCmFromScale(60, 0.4, 0.5), 48);
});

test('iris diameter uses the wider diameter of each ring and averages both eyes', () => {
  const face = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  // Ring 1: horizontal 0.02 wide, vertical squeezed by the eyelid
  face[469] = { x: 0.41, y: 0.5 };
  face[471] = { x: 0.39, y: 0.5 };
  face[470] = { x: 0.4, y: 0.495 };
  face[472] = { x: 0.4, y: 0.505 };
  // Ring 2: 0.03 wide
  face[474] = { x: 0.615, y: 0.5 };
  face[476] = { x: 0.585, y: 0.5 };
  face[475] = { x: 0.6, y: 0.49 };
  face[477] = { x: 0.6, y: 0.51 };
  const px = irisDiameterPx(face, 1000, 1000);
  assert.ok(px !== undefined && Math.abs(px - 25) < 1e-6);
  assert.equal(irisDiameterPx([], 1000, 1000), undefined);
});

test('smoothing is frame-rate independent and dampens jitter', () => {
  // Two 1/60 s steps equal one 1/30 s step
  const a60 = emaAlpha(1 / 60, 0.4);
  const a30 = emaAlpha(1 / 30, 0.4);
  assert.ok(Math.abs(1 - (1 - a60) ** 2 - a30) < 1e-12);

  const base: PoseMetrics = {
    hasBothShoulders: true,
    shoulderWidth: 0.4,
    shoulderAngleDeg: 0,
    shoulderTiltSignedDeg: 0,
    neckVerticalRatio: 0.6,
    centerX: 0.5,
    box: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
  };
  const spike = { ...base, shoulderTiltSignedDeg: 20 };
  const smoothed = smoothMetrics(base, spike, 1 / 30);
  assert.ok((smoothed.shoulderTiltSignedDeg ?? 0) < 2, 'a one-frame spike is mostly filtered out');
});

test('localized RULA labels and threshold notes support English', () => {
  assert.match(getRulaNeckLabel(3, 'en'), /RULA 3/);
  assert.match(getRulaNeckLabel(4, 'en'), /extension/i);
  assert.match(getRulaNeckLabel(3, 'vi'), /Cúi trên 20°/);
  assert.match(getThresholdSourceNote('maxNeckFlexionDeg', 'en'), /RULA/);
  assert.match(getThresholdSourceNote('maxProximityRatio', 'vi'), /cúi sát vở/i);
});
