import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALIBRATION_CONFIG as CFG,
  startCalibrationState,
  stepCalibration,
  checkFraming,
  finishCalibration,
  type CalibrationState,
  type CalibrationEvent,
} from '../src/modules/posture/services/calibration-guide.ts';
import { evaluatePersonalPosture } from '../src/modules/posture/services/posture-evaluator-core.ts';
import type { PoseMetrics } from '../src/modules/vision/types/vision.types.ts';

const DT = 1 / 30;

function metrics(overrides: Partial<PoseMetrics> = {}): PoseMetrics {
  return {
    shoulderWidth: 0.35,
    shoulderAngleDeg: 2,
    shoulderTiltSignedDeg: 2,
    neckVerticalRatio: 0.6,
    centerX: 0.5,
    box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
    ...overrides,
  };
}

function run(
  state: CalibrationState,
  seconds: number,
  m: PoseMetrics | undefined | ((i: number) => PoseMetrics | undefined)
) {
  const events: CalibrationEvent[] = [];
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) {
    const r = stepCalibration(state, typeof m === 'function' ? m(i) : m, DT);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

test('start plays the instruction clip', () => {
  const { state, events } = startCalibrationState();
  assert.equal(state.phase, 'positioning');
  assert.deepEqual(events, [{ type: 'voice', clip: 'calib-start' }]);
});

test('happy path: position, hold still 3s, baseline saved with tilt offset', () => {
  let { state } = startCalibrationState();
  // Countdown must not start while the instruction is still being spoken
  ({ state } = run(state, 3, metrics()));
  assert.equal(state.phase, 'positioning');
  ({ state } = run(state, 2, metrics()));
  assert.equal(state.phase, 'sampling');

  const r = run(state, 3.2, metrics());
  const completed = r.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.calibrated, true);
  assert.ok(Math.abs(completed.baseline.shoulderWidth - 0.35) < 1e-9);
  assert.ok(Math.abs((completed.baseline.tiltOffsetDeg ?? 0) - 2) < 1e-9);
  assert.ok(r.events.some((e) => e.type === 'voice' && e.clip === 'calib-done'));
  assert.equal(r.state.phase, 'done');

  // The done message disappears by itself
  assert.equal(run(r.state, 3, metrics()).state.phase, 'idle');
});

test('framing hints and periodic retry prompt, then fails after the timeout', () => {
  assert.equal(checkFraming(undefined), 'no-person');
  assert.equal(checkFraming(metrics({ centerX: 0.9 })), 'off-center');
  assert.equal(checkFraming(metrics({ shoulderWidth: 0.08 })), 'too-far');
  assert.equal(checkFraming(metrics({ shoulderWidth: 0.8 })), 'too-close');
  assert.equal(checkFraming(metrics()), undefined);

  let { state } = startCalibrationState();
  const r = run(state, CFG.positioningTimeoutSeconds + 1, undefined);
  const retries = r.events.filter((e) => e.type === 'voice' && e.clip === 'calib-retry').length;
  assert.ok(retries >= 2, `expected repeated retry prompts, got ${retries}`);
  assert.equal(r.state.phase, 'failed');
  assert.equal(r.state.failure, 'not-framed');
});

test('moving during the countdown restarts it, too much movement fails', () => {
  let { state } = startCalibrationState();
  ({ state } = run(state, 5, metrics()));
  assert.equal(state.phase, 'sampling');

  // Lean in sharply after 1 second of samples
  const moved = run(state, 1.2, (i) => metrics({ shoulderWidth: i < 30 ? 0.35 : 0.5 }));
  assert.ok(moved.events.some((e) => e.type === 'restarted'));
  assert.equal(moved.state.phase, 'sampling');
  assert.equal(moved.state.restarts, 1);

  // Keep fidgeting
  const fidget = run(moved.state, 10, (i) => metrics({ shoulderWidth: Math.floor(i / 10) % 2 ? 0.5 : 0.35 }));
  assert.equal(fidget.state.phase, 'failed');
  assert.equal(fidget.state.failure, 'moving');
});

test('leaving the frame during the countdown goes back to positioning', () => {
  let { state } = startCalibrationState();
  ({ state } = run(state, 5, metrics()));
  const r = run(state, 1, undefined);
  assert.equal(r.state.phase, 'positioning');
  assert.equal(r.state.issue, 'no-person');
});

test('a slouched or tilted calibration is rejected with the matching voice clip', () => {
  const samples = (neck: number, tilt: number) =>
    Array.from({ length: 60 }, () => ({ shoulderWidth: 0.35, neckVerticalRatio: neck, tiltSignedDeg: tilt }));
  assert.equal(finishCalibration(samples(0.3, 0)).failure, 'slouching');
  assert.equal(finishCalibration(samples(0.6, 12)).failure, 'tilted');
  assert.equal(finishCalibration(samples(0.6, 0).slice(0, 5)).failure, 'too-few-samples');
  assert.ok(finishCalibration(samples(0.6, -4)).baseline);

  let { state } = startCalibrationState();
  ({ state } = run(state, 5, metrics({ neckVerticalRatio: 0.3 })));
  const r = run(state, 3.2, metrics({ neckVerticalRatio: 0.3 }));
  assert.equal(r.state.failure, 'slouching');
  assert.ok(r.events.some((e) => e.type === 'voice' && e.clip === 'slouch'));
});

test('tilt offset from calibration cancels a camera that is not level', () => {
  const pose = [{ landmarks: [], metrics: metrics({ shoulderAngleDeg: 10, shoulderTiltSignedDeg: 10 }) }];
  const thresholds = { maxShoulderAngle: 8, maxProximityRatio: 125, minNeckRatio: 78 };
  const base = { calibrated: true, shoulderWidth: 0.35, neckVerticalRatio: 0.6 };

  const uncalibrated = evaluatePersonalPosture(pose, DT, 0, { ...base, tiltOffsetDeg: 0 }, thresholds, 3);
  assert.equal(uncalibrated.telemetry?.isTilted, true);

  const calibrated = evaluatePersonalPosture(pose, DT, 0, { ...base, tiltOffsetDeg: 6 }, thresholds, 3);
  assert.equal(calibrated.telemetry?.isTilted, false);
  assert.equal(calibrated.telemetry?.shoulderAngleDeg, 4);
});

test('each framing problem gets its own voice line, a changed problem is announced sooner', () => {
  const voices = (events: CalibrationEvent[]) =>
    events.filter((e) => e.type === 'voice').map((e) => (e.type === 'voice' ? e.clip : ''));

  let { state } = startCalibrationState();
  // Off-center through the instruction: first prompt right after it ends
  let r = run(state, 5, metrics({ centerX: 0.9 }));
  assert.deepEqual(voices(r.events), ['calib-center']);

  // Student moves to the middle but too close: announced after ~3s, not 8s
  r = run(r.state, 3.5, metrics({ shoulderWidth: 0.8 }));
  assert.deepEqual(voices(r.events), ['calib-too-close']);

  // Same problem is repeated only every 8s
  const same = run(r.state, 5, metrics({ shoulderWidth: 0.8 }));
  assert.deepEqual(voices(same.events), []);

  const far = run(same.state, 3.5, metrics({ shoulderWidth: 0.08 }));
  assert.deepEqual(voices(far.events), ['calib-too-far']);
});

test('failing because the student moved plays calib-moving', () => {
  let { state } = startCalibrationState();
  ({ state } = run(state, 5, metrics()));
  const r = run(state, 12, (i) => metrics({ shoulderWidth: Math.floor(i / 10) % 2 ? 0.5 : 0.35 }));
  assert.equal(r.state.failure, 'moving');
  assert.ok(r.events.some((e) => e.type === 'voice' && e.clip === 'calib-moving'));
});
