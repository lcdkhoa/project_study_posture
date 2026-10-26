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

function makePose(overrides: Partial<DetectedPose['metrics']>): DetectedPose {
  return {
    landmarks: [],
    metrics: {
      shoulderWidth: 0.4,
      shoulderAngleDeg: 2.0,
      neckVerticalRatio: 0.6,
      centerX: 0.5,
      box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
      ...overrides,
    },
  };
}

test('evaluatePersonalPosture emits exactly one alert per violation episode', () => {
  const tilted = [makePose({ shoulderAngleDeg: 12 })];
  let duration = 0;
  let alerts = 0;
  // 10 seconds of continuous violation at 30 FPS
  for (let i = 0; i < 300; i++) {
    const r = evaluatePersonalPosture(tilted, 1 / 30, duration, defaultBaseline, defaultThresholds, 3.0);
    duration = r.violationDuration;
    alerts += r.newAlerts.length;
    if (r.newAlerts.length) assert.deepEqual(r.newAlerts[0].kinds, ['tilt']);
  }
  assert.equal(alerts, 1);

  // Good posture resets the episode, a new violation alerts again
  const reset = evaluatePersonalPosture([makePose({})], 1 / 30, duration, defaultBaseline, defaultThresholds, 3.0);
  assert.equal(reset.violationDuration, 0);
  const again = evaluatePersonalPosture(tilted, 3.5, 0, defaultBaseline, defaultThresholds, 3.0);
  assert.equal(again.newAlerts.length, 1);
});

test('evaluateClassroomPosture reports slouch kind and clears timers of absent students', () => {
  const slouching = [makePose({ neckVerticalRatio: 0.3, shoulderWidth: 0.3 })];
  const timers: Record<string, number> = { 'HS #1': 2.95, 'HS #4': 9 };
  const r = evaluateClassroomPosture(slouching, 0.1, timers, defaultThresholds, 3.0, false);

  assert.deepEqual(r.violationKinds, ['slouch']);
  assert.equal(r.newAlerts.length, 1);
  assert.equal(r.newAlerts[0].studentId, 'HS #1');
  assert.deepEqual(r.newAlerts[0].kinds, ['slouch']);
  assert.equal(timers['HS #4'], undefined);
});

test('pickPrimaryPose chooses the closest (widest) person', async () => {
  const { pickPrimaryPose } = await import('../src/modules/posture/services/posture-evaluator-core.ts');
  const near = makePose({ shoulderWidth: 0.5 });
  const far = makePose({ shoulderWidth: 0.2 });
  assert.equal(pickPrimaryPose([far, near]), near);
  assert.equal(pickPrimaryPose([]), undefined);
});

test('pickAlertClip maps violations to voice clips', async () => {
  const { pickAlertClip } = await import('../src/modules/posture/services/alert-phrases.ts');
  assert.equal(pickAlertClip('personal', ['close', 'tilt']).clip, 'close');
  assert.equal(pickAlertClip('personal', []).clip, 'generic');
  const c = pickAlertClip('classroom', ['slouch'], 'HS #2');
  assert.equal(c.clip, 'classroom');
  assert.ok(c.text.includes('HS #2'));
});
