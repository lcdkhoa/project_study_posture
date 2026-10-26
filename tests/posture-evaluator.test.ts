import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePersonalPosture,
  evaluateClassroomPosture,
  createClassroomState,
  startClassroomCalibration,
  pickPrimaryPose,
  type PersonalEvaluationContext,
} from '../src/modules/posture/services/posture-evaluator-core.ts';
import { DEFAULT_THRESHOLDS } from '../src/modules/posture/services/posture-science.ts';
import type { DetectedPose, PoseMetrics, SideMetrics } from '../src/modules/vision/types/vision.types.ts';
import type { PostureBaseline } from '../src/modules/posture/types/posture.types.ts';

const frontBaseline: PostureBaseline = {
  calibrated: true,
  view: 'front',
  shoulderWidth: 0.4,
  neckVerticalRatio: 0.6,
  tiltOffsetDeg: 0,
  headTiltOffsetDeg: 0,
};

const sideBaseline: PostureBaseline = {
  calibrated: true,
  view: 'side',
  shoulderWidth: 0.05,
  neckVerticalRatio: 0.6,
  neckAngleDeg: 15,
  trunkAngleDeg: 5,
};

function makePose(overrides: Partial<PoseMetrics> = {}): DetectedPose {
  return {
    landmarks: [],
    metrics: {
      shoulderWidth: 0.4,
      shoulderAngleDeg: 2,
      shoulderTiltSignedDeg: 2,
      headTiltSignedDeg: 0,
      neckVerticalRatio: 0.6,
      centerX: 0.5,
      box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
      ...overrides,
    },
  };
}

function sidePose(side: Partial<SideMetrics>): DetectedPose {
  return makePose({ side: { facing: 1, neckAngleDeg: 15, trunkAngleDeg: 5, bodyHeight: 0.6, ...side } });
}

function ctx(overrides: Partial<PersonalEvaluationContext> = {}): PersonalEvaluationContext {
  return { view: 'front', baseline: frontBaseline, thresholds: DEFAULT_THRESHOLDS, delaySeconds: 3, ...overrides };
}

test('front view: upright posture at a safe distance has no violation', () => {
  const r = evaluatePersonalPosture([makePose()], 0.1, 0, ctx({ eyeDistanceCm: 60 }));
  assert.equal(r.hasViolation, false);
  assert.equal(r.violationDuration, 0);
  assert.equal(r.telemetry?.headHeightPct, 100);
  assert.equal(r.telemetry?.eyeDistanceCm, 60);
  assert.equal(r.telemetry?.distanceSource, 'iris');
});

test('front view: debounces a violation until the delay', () => {
  const tilted = [makePose({ shoulderAngleDeg: 12, shoulderTiltSignedDeg: 12 })];
  const r1 = evaluatePersonalPosture(tilted, 1, 0, ctx());
  assert.equal(r1.hasViolation, true);
  assert.equal(r1.isConfirmedViolation, false);
  assert.ok(r1.reasons.includes('Lệch vai'));

  const r2 = evaluatePersonalPosture(tilted, 1.2, 2, ctx());
  assert.equal(r2.isConfirmedViolation, true);
  assert.equal(r2.violationDuration, 3.2);
});

test('front view: exactly one alert per violation episode', () => {
  const tilted = [makePose({ shoulderTiltSignedDeg: 12 })];
  let duration = 0;
  let alerts = 0;
  let previous;
  for (let i = 0; i < 300; i++) {
    const r = evaluatePersonalPosture(tilted, 1 / 30, duration, ctx({ previous }));
    duration = r.violationDuration;
    previous = r.telemetry;
    alerts += r.newAlerts.length;
    if (r.newAlerts.length) assert.deepEqual(r.newAlerts[0].kinds, ['tilt']);
  }
  assert.equal(alerts, 1);

  const reset = evaluatePersonalPosture([makePose()], 1 / 30, duration, ctx());
  assert.equal(reset.violationDuration, 0);
});

test('front view: distance uses iris cm, then scaled cm, then the % fallback', () => {
  const near = [makePose({ shoulderWidth: 0.5 })];

  const iris = evaluatePersonalPosture(near, 0.1, 0, ctx({ eyeDistanceCm: 40 }));
  assert.equal(iris.telemetry?.distanceSource, 'iris');
  assert.equal(iris.telemetry?.isTooClose, true);
  assert.ok(iris.reasons[0].startsWith('Ngồi quá gần (~40 cm)'));

  // Calibrated at 60 cm with width 0.4; width 0.5 -> 60 * 0.4 / 0.5 = 48 cm
  const scaled = evaluatePersonalPosture(near, 0.1, 0, ctx({ baseline: { ...frontBaseline, eyeDistanceCm: 60 } }));
  assert.equal(scaled.telemetry?.distanceSource, 'scaled');
  assert.equal(scaled.telemetry?.eyeDistanceCm, 48);
  assert.equal(scaled.telemetry?.isTooClose, true);

  // No cm at all: 125% of the calibrated shoulder width
  const relative = evaluatePersonalPosture(near, 0.1, 0, ctx());
  assert.equal(relative.telemetry?.distanceSource, 'relative');
  assert.equal(relative.telemetry?.proximityPct, 125);
  assert.equal(relative.telemetry?.isTooClose, false);
  const closer = evaluatePersonalPosture([makePose({ shoulderWidth: 0.52 })], 0.1, 0, ctx());
  assert.equal(closer.telemetry?.isTooClose, true);
});

test('front view: head drop and head side bend are relative to calibration', () => {
  const dropped = evaluatePersonalPosture([makePose({ neckVerticalRatio: 0.48 })], 0.1, 0, ctx());
  assert.equal(dropped.telemetry?.headHeightPct, 80);
  assert.equal(dropped.telemetry?.isHeadDropped, true);
  assert.deepEqual(dropped.violationKinds, ['slouch']);

  const headTilt = evaluatePersonalPosture([makePose({ headTiltSignedDeg: 14 })], 0.1, 0, ctx());
  assert.equal(headTilt.telemetry?.isHeadTilted, true);
  assert.ok(headTilt.reasons.includes('Nghiêng đầu'));
  // The same tilt recorded while sitting straight is not a violation
  const offset = evaluatePersonalPosture(
    [makePose({ headTiltSignedDeg: 14 })],
    0.1,
    0,
    ctx({ baseline: { ...frontBaseline, headTiltOffsetDeg: 12 } })
  );
  assert.equal(offset.telemetry?.isHeadTilted, false);
});

test('front view: tilt offset from calibration cancels a camera that is not level', () => {
  const pose = [makePose({ shoulderAngleDeg: 10, shoulderTiltSignedDeg: 10 })];
  const uncorrected = evaluatePersonalPosture(pose, 0.1, 0, ctx());
  assert.equal(uncorrected.telemetry?.isTilted, true);
  const corrected = evaluatePersonalPosture(pose, 0.1, 0, ctx({ baseline: { ...frontBaseline, tiltOffsetDeg: 6 } }));
  assert.equal(corrected.telemetry?.isTilted, false);
  assert.equal(corrected.telemetry?.shoulderTiltDeg, 4);
});

test('front view without calibration: no relative measures, iris distance still works', () => {
  const r = evaluatePersonalPosture(
    [makePose({ neckVerticalRatio: 0.2 })],
    0.1,
    0,
    ctx({ baseline: { ...frontBaseline, calibrated: false }, eyeDistanceCm: 35 })
  );
  assert.equal(r.telemetry?.headHeightPct, undefined);
  assert.equal(r.telemetry?.isHeadDropped, false);
  assert.equal(r.telemetry?.isTooClose, true);
  assert.equal(r.annotatedPoses[0].label, 'Đang lệch');
});

test('hysteresis: a value hovering at the threshold does not flicker', () => {
  const at = (deg: number, previous?: ReturnType<typeof evaluatePersonalPosture>['telemetry']) =>
    evaluatePersonalPosture([makePose({ shoulderTiltSignedDeg: deg })], 0.1, 0, ctx({ previous })).telemetry;
  const on = at(9);
  assert.equal(on?.isTilted, true);
  // Back to 7.5 deg (below 8 but within the 2 deg margin): still on
  assert.equal(at(7.5, on)?.isTilted, true);
  // Well below: off
  assert.equal(at(5.5, on)?.isTilted, false);
  // Without a previous "on", 7.5 is fine
  assert.equal(at(7.5)?.isTilted, false);
});

test('side view: neck and trunk flexion in degrees with RULA neck score', () => {
  const side = (s: Partial<SideMetrics>) =>
    evaluatePersonalPosture([sidePose(s)], 0.1, 0, ctx({ view: 'side', baseline: sideBaseline }));

  const upright = side({});
  assert.equal(upright.hasViolation, false);
  assert.equal(upright.telemetry?.neckFlexionDeg, 0);
  assert.equal(upright.telemetry?.rulaNeckScore, 1);

  const reading = side({ neckAngleDeg: 30 }); // 15 deg more than upright
  assert.equal(reading.telemetry?.rulaNeckScore, 2);
  assert.equal(reading.telemetry?.isNeckFlexed, false);

  const bent = side({ neckAngleDeg: 40 }); // 25 deg
  assert.equal(bent.telemetry?.rulaNeckScore, 3);
  assert.equal(bent.telemetry?.isNeckFlexed, true);
  assert.ok(bent.reasons.includes('Cúi cổ 25°'));
  assert.deepEqual(bent.violationKinds, ['slouch']);

  const slumped = side({ trunkAngleDeg: 30 }); // 25 deg trunk flexion
  assert.equal(slumped.telemetry?.isTrunkFlexed, true);
  assert.ok(slumped.reasons.includes('Gập người 25°'));
});

test('side view: needs a side baseline and a visible ear-shoulder-hip chain', () => {
  const noChain = evaluatePersonalPosture([makePose()], 0.1, 0, ctx({ view: 'side', baseline: sideBaseline }));
  assert.equal(noChain.annotatedPoses.length, 0);
  assert.ok(noChain.reasons[0].includes('bên hông'));

  // A front baseline cannot be used to judge side angles
  const wrongBaseline = evaluatePersonalPosture([sidePose({ neckAngleDeg: 60 })], 0.1, 0, ctx({ view: 'side' }));
  assert.equal(wrongBaseline.hasViolation, false);
  assert.equal(wrongBaseline.telemetry?.neckFlexionDeg, undefined);
});

test('pickPrimaryPose: widest person from the front, tallest visible chain from the side', () => {
  const near = makePose({ shoulderWidth: 0.5 });
  const far = makePose({ shoulderWidth: 0.2 });
  assert.equal(pickPrimaryPose([far, near]), near);
  assert.equal(pickPrimaryPose([]), undefined);

  const big = sidePose({ bodyHeight: 0.8 });
  const small = sidePose({ bodyHeight: 0.4 });
  assert.equal(pickPrimaryPose([small, near, big], 'side'), big);
  assert.equal(pickPrimaryPose([near], 'side'), undefined);
});

// ---------------------------------------------------------------------------
// Classroom
// ---------------------------------------------------------------------------

const student = (centerX: number, overrides: Partial<PoseMetrics> = {}) =>
  makePose({ shoulderWidth: 0.2, centerX, ...overrides });

function recordBaseline(state: ReturnType<typeof createClassroomState>, poses: DetectedPose[]) {
  startClassroomCalibration(state);
  let calibrated: number | undefined;
  for (let i = 0; i < 100 && calibrated === undefined; i++) {
    calibrated = evaluateClassroomPosture(poses, 1 / 30, state, DEFAULT_THRESHOLDS, 3, false).calibratedStudents;
  }
  return calibrated;
}

test('classroom: each student is compared with their own recorded posture', () => {
  const state = createClassroomState();
  // Different body proportions: no fixed ratio could judge both
  const upright = [student(0.3, { neckVerticalRatio: 0.45 }), student(0.7, { neckVerticalRatio: 0.7 })];
  assert.equal(recordBaseline(state, upright), 2);

  const ok = evaluateClassroomPosture(upright, 0.1, state, DEFAULT_THRESHOLDS, 3, false);
  assert.equal(ok.hasViolation, false);
  assert.deepEqual(
    ok.annotatedPoses.map((p) => p.studentId),
    ['HS #1', 'HS #2']
  );
  assert.equal(ok.annotatedPoses[0].readings?.headHeightPct, 100);

  // HS #2 drops the head to 70% of their own upright height
  const dropped = [upright[0], student(0.7, { neckVerticalRatio: 0.49 })];
  let r = evaluateClassroomPosture(dropped, 0.1, state, DEFAULT_THRESHOLDS, 3, false);
  assert.deepEqual(r.violationKinds, ['slouch']);
  for (let i = 0; i < 40 && !r.isConfirmedViolation; i++) {
    r = evaluateClassroomPosture(dropped, 0.1, state, DEFAULT_THRESHOLDS, 3, false);
  }
  assert.equal(r.isConfirmedViolation, true);
  assert.ok(r.violatingStudents[0].startsWith('HS #2'));
});

test('classroom: alerts once per episode and keeps ids when a neighbour leaves', () => {
  const state = createClassroomState();
  const upright = [student(0.2), student(0.5), student(0.8)];
  recordBaseline(state, upright);

  const tilted = [student(0.2), student(0.5), student(0.8, { shoulderTiltSignedDeg: 15 })];
  let alerts = 0;
  for (let i = 0; i < 100; i++) {
    const r = evaluateClassroomPosture(tilted, 0.1, state, DEFAULT_THRESHOLDS, 3, false);
    for (const a of r.newAlerts) {
      alerts++;
      assert.equal(a.studentId, 'HS #3');
      assert.deepEqual(a.kinds, ['tilt']);
    }
  }
  assert.equal(alerts, 1);

  // HS #2 leaves: HS #3 keeps its number (matched by seat position, not by order)
  const r = evaluateClassroomPosture([student(0.2), student(0.8)], 0.1, state, DEFAULT_THRESHOLDS, 3, false);
  assert.deepEqual(
    r.annotatedPoses.map((p) => p.studentId),
    ['HS #1', 'HS #3']
  );
});

test('classroom: without a recorded baseline only shoulder tilt is judged', () => {
  const state = createClassroomState();
  const r = evaluateClassroomPosture(
    [student(0.5, { neckVerticalRatio: 0.1 })],
    0.1,
    state,
    DEFAULT_THRESHOLDS,
    3,
    false
  );
  assert.equal(r.hasViolation, false);
  assert.equal(r.annotatedPoses[0].readings?.hasBaseline, false);
  assert.ok(r.annotatedPoses[0].label.includes('chưa ghi mốc'));
});

test('pickAlertClip maps violations to voice clips', async () => {
  const { pickAlertClip } = await import('../src/modules/posture/services/alert-phrases.ts');
  assert.equal(pickAlertClip('personal', ['close', 'tilt']).clip, 'close');
  assert.equal(pickAlertClip('personal', []).clip, 'generic');
  const c = pickAlertClip('classroom', ['slouch'], 'HS #2');
  assert.equal(c.clip, 'classroom');
  assert.ok(c.text.includes('HS #2'));
});
