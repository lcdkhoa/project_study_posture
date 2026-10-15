import test from 'node:test';
import assert from 'node:assert/strict';
import { CalibrationManager } from '../src/modules/posture/services/calibration-manager.ts';
import {
  evaluatePersonalPosture,
  evaluateClassroomPosture,
} from '../src/modules/posture/services/posture-evaluator-core.ts';
import type { DetectedPose } from '../src/modules/vision/types/vision.types.ts';
import type { PostureBaseline, PostureThresholds } from '../src/modules/posture/types/posture.types.ts';

const defaultBaseline: PostureBaseline = {
  calibrated: true,
  shoulderWidth: 0.4,
  neckVerticalRatio: 0.6,
};

const defaultThresholds: PostureThresholds = {
  maxShoulderAngle: 8,
  maxProximityRatio: 125,
  minNeckRatio: 78,
};

test('CalibrationManager collects samples and averages them correctly', () => {
  const manager = new CalibrationManager();
  assert.equal(manager.getSampleCount(), 0);

  manager.addSample({ shoulderWidth: 0.4, neckVerticalRatio: 0.5 });
  manager.addSample({ shoulderWidth: 0.5, neckVerticalRatio: 0.7 });
  assert.equal(manager.getSampleCount(), 2);

  const baseline = manager.calculateBaseline();
  assert.equal(baseline.calibrated, true);
  assert.equal(baseline.shoulderWidth, 0.45);
  assert.equal(baseline.neckVerticalRatio, 0.6);

  manager.reset();
  assert.equal(manager.getSampleCount(), 0);
});

test('evaluatePersonalPosture detects good posture', () => {
  const poses: DetectedPose[] = [
    {
      landmarks: [],
      metrics: {
        shoulderWidth: 0.4,
        shoulderAngleDeg: 2.0,
        neckVerticalRatio: 0.6,
        centerX: 0.5,
        box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
      },
    },
  ];

  const result = evaluatePersonalPosture(poses, 0.1, 0, defaultBaseline, defaultThresholds, 3.0);
  assert.equal(result.hasViolation, false);
  assert.equal(result.isConfirmedViolation, false);
  assert.equal(result.violationDuration, 0);
  assert.ok(result.telemetry);
  assert.equal(result.telemetry.isTilted, false);
  assert.equal(result.telemetry.isSlouching, false);
  assert.equal(result.telemetry.isTooClose, false);
});

test('evaluatePersonalPosture debounces violation until delay threshold', () => {
  // Tilted posture: angle 12° > max 8°
  const tiltedPose: DetectedPose[] = [
    {
      landmarks: [],
      metrics: {
        shoulderWidth: 0.4,
        shoulderAngleDeg: 12.0,
        neckVerticalRatio: 0.6,
        centerX: 0.5,
        box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
      },
    },
  ];

  // Frame 1: dt = 1.0s, previous duration = 0 -> now 1.0s < 3.0s delay
  const r1 = evaluatePersonalPosture(tiltedPose, 1.0, 0, defaultBaseline, defaultThresholds, 3.0);
  assert.equal(r1.hasViolation, true);
  assert.equal(r1.isConfirmedViolation, false);
  assert.equal(r1.violationDuration, 1.0);
  assert.ok(r1.reasons.includes('Lệch vai'));

  // Frame 2: accumulated duration reaches 3.2s >= 3.0s delay -> confirmed violation
  const r2 = evaluatePersonalPosture(tiltedPose, 1.2, 2.0, defaultBaseline, defaultThresholds, 3.0);
  assert.equal(r2.hasViolation, true);
  assert.equal(r2.isConfirmedViolation, true);
  assert.equal(r2.violationDuration, 3.2);
});

test('evaluateClassroomPosture tags students and detects individual slouching', () => {
  const students: DetectedPose[] = [
    {
      landmarks: [],
      metrics: {
        shoulderWidth: 0.3,
        shoulderAngleDeg: 3.0,
        neckVerticalRatio: 0.55, // Upright: neckPct = (0.55 / 0.54) * 100 > 78%
        centerX: 0.3,
        box: { minX: 0.2, maxX: 0.4, minY: 0.2, maxY: 0.7 },
      },
    },
    {
      landmarks: [],
      metrics: {
        shoulderWidth: 0.3,
        shoulderAngleDeg: 3.0,
        neckVerticalRatio: 0.30, // Slouching: neckPct = (0.30 / 0.54) * 100 ~ 55% < 78%
        centerX: 0.7,
        box: { minX: 0.6, maxX: 0.8, minY: 0.3, maxY: 0.8 },
      },
    },
  ];

  const studentTimers: Record<string, number> = { 'HS #2': 3.5 }; // HS #2 has been slouching for 3.5s >= 3.0s
  const result = evaluateClassroomPosture(students, 0.1, studentTimers, defaultThresholds, 3.0, false);

  assert.equal(result.annotatedPoses.length, 2);
  assert.equal(result.hasViolation, true);
  assert.equal(result.isConfirmedViolation, true);
  assert.ok(result.violatingStudents.some((s) => s.startsWith('HS #2')));
});
