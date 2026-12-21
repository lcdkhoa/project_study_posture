import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CALIBRATION_CONFIG as CFG,
  startCalibrationState,
  stepCalibration,
  skipCountdown,
  checkFraming,
  finishCalibration,
  advisoryFromBaseline,
  advisoryMessage,
  isCalibrationDisplayChanged,
  type CalibrationState,
  type CalibrationEvent,
} from '../src/modules/posture/services/calibration-guide.ts';
import type { PoseMetrics, SideMetrics } from '../src/modules/vision/types/vision.types.ts';

const DT = 1 / 30;

function metrics(overrides: Partial<PoseMetrics> = {}): PoseMetrics {
  return {
    hasBothShoulders: true,
    shoulderWidth: 0.35,
    shoulderAngleDeg: 2,
    shoulderTiltSignedDeg: 2,
    neckVerticalRatio: 0.6,
    centerX: 0.5,
    box: { minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.8 },
    ...overrides,
  };
}

function sideMetrics(side: Partial<SideMetrics> = {}): PoseMetrics {
  return metrics({ shoulderWidth: 0.05, side: { facing: 1, neckAngleDeg: 15, trunkAngleDeg: 5, bodyHeight: 0.6, ...side } });
}

function run(
  state: CalibrationState,
  seconds: number,
  m: PoseMetrics | undefined | ((i: number) => PoseMetrics | undefined),
  eyeDistanceCm?: number,
  rollDeg?: number
) {
  const events: CalibrationEvent[] = [];
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) {
    const r = stepCalibration(state, typeof m === 'function' ? m(i) : m, DT, CFG, eyeDistanceCm, rollDeg);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

const voices = (events: CalibrationEvent[]) =>
  events.filter((e) => e.type === 'voice').map((e) => (e.type === 'voice' ? e.clip : ''));
const ticks = (events: CalibrationEvent[]) => events.filter((e) => e.type === 'tick').length;

/** Skips the countdown and frames the student until the recording starts. */
function toSampling(state: CalibrationState, m: PoseMetrics, eyeDistanceCm?: number) {
  return run(skipCountdown(state), 1.5, m, eyeDistanceCm).state;
}

test('without a tilt sensor, calibration counts down with the instruction clip', () => {
  const { state, events } = startCalibrationState();
  assert.equal(state.phase, 'countdown');
  assert.equal(state.levelChecked, false);
  assert.deepEqual(events, [{ type: 'voice', clip: 'calib-start' }]);
});

test('with a tilt sensor, calibration starts by leveling the phone', () => {
  const { state, events } = startCalibrationState('front', true);
  assert.equal(state.phase, 'leveling');
  assert.deepEqual(events, []);
});

test('tilted phone is asked to stand upright, then level-ok starts the countdown', () => {
  const { state } = startCalibrationState('front', true);
  const tilted = run(state, 1, metrics(), undefined, 7);
  assert.ok(voices(tilted.events).includes('calib-level'));
  assert.equal(tilted.state.phase, 'leveling');

  const level = run(tilted.state, 0.6, metrics(), undefined, 1);
  assert.ok(level.events.some((e) => e.type === 'level-ok'));
  assert.ok(voices(level.events).includes('calib-start'));
  assert.equal(level.state.phase, 'countdown');
  assert.equal(level.state.levelChecked, true);
});

test('sensor never reports: skips leveling', () => {
  const { state } = startCalibrationState('front', true);
  const r = run(state, 1.6, metrics(), undefined, undefined);
  assert.equal(r.state.phase, 'countdown');
  assert.equal(r.state.levelChecked, false);
  assert.ok(voices(r.events).includes('calib-start'));
});

test('leveling times out: goes on to the countdown without the level check', () => {
  const { state } = startCalibrationState('front', true);
  const r = run(state, CFG.positioningTimeoutSeconds + 0.5, metrics(), undefined, 10);
  assert.equal(r.state.phase, 'countdown');
  assert.equal(r.state.levelChecked, false);
  assert.equal(r.state.levelSkipped, true);
  assert.equal(r.state.failure, undefined);
  assert.ok(voices(r.events).filter((c) => c === 'calib-level').length >= 3, 'the prompt repeats');
  assert.equal(voices(r.events).at(-1), 'calib-start');
  assert.ok(!r.events.some((e) => e.type === 'failed' || e.type === 'level-ok'));

  // The baseline is saved as unchecked, so the shoulder advice keeps the camera-level hint
  const sampling = toSampling(r.state, metrics());
  const done = run(sampling, CFG.sampleSeconds + 0.2, metrics());
  const completed = done.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.levelChecked, false);
});

test('a retry after a skipped level check starts with a clean state', () => {
  const { state } = startCalibrationState('front', true);
  assert.equal(state.levelSkipped, false);
});

test('countdown ticks only after the instruction, then positions', () => {
  const { state } = startCalibrationState();
  // The instruction lasts about 5.4 s: no tick may sound over it
  const speaking = run(state, 4.9, metrics());
  assert.equal(ticks(speaking.events), 0);
  // Ticks at 5 s and 6 s
  const last = run(speaking.state, 2, metrics());
  assert.equal(ticks(last.events), 2);
  assert.equal(last.state.phase, 'countdown');
  // At 7 s the countdown ends without a tick
  const end = run(last.state, 0.2, metrics());
  assert.equal(ticks(end.events), 0);
  assert.equal(end.state.phase, 'positioning');
});

test('skipCountdown jumps to positioning', () => {
  const { state } = startCalibrationState();
  const skipped = skipCountdown(run(state, 2, metrics()).state);
  assert.equal(skipped.phase, 'positioning');
  assert.equal(skipped.phaseElapsed, 0);
  // Any other phase is left as it is
  assert.equal(skipCountdown(skipped), skipped);
});

test('sampling says hold and ticks', () => {
  const { state } = startCalibrationState();
  const positioned = run(skipCountdown(state), 1.5, metrics());
  assert.equal(positioned.state.phase, 'sampling');
  assert.ok(voices(positioned.events).includes('calib-hold'));

  const sampling = run(positioned.state, 3, metrics());
  assert.equal(ticks(sampling.events), 2);
});

test('happy path: count down, position, hold still 3s, baseline saved with tilt offset', () => {
  let { state } = startCalibrationState();
  // Framing is not checked while the student is still walking back to the seat
  ({ state } = run(state, 5, metrics()));
  assert.equal(state.phase, 'countdown');
  ({ state } = run(state, 2.1, metrics()));
  assert.equal(state.phase, 'positioning');
  ({ state } = run(state, 1.5, metrics()));
  assert.equal(state.phase, 'sampling');

  const r = run(state, 3.2, metrics());
  const completed = r.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.calibrated, true);
  assert.equal(completed.baseline.levelChecked, false);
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

  const { state } = startCalibrationState();
  const r = run(skipCountdown(state), CFG.positioningTimeoutSeconds + 1, undefined);
  const retries = r.events.filter((e) => e.type === 'voice' && e.clip === 'calib-retry').length;
  assert.ok(retries >= 2, `expected repeated retry prompts, got ${retries}`);
  assert.equal(r.state.phase, 'failed');
  assert.equal(r.state.failure, 'not-framed');
});

test('moving during the recording restarts it, too much movement fails', () => {
  const state = toSampling(startCalibrationState().state, metrics());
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

test('leaving the frame during the recording goes back to positioning', () => {
  const state = toSampling(startCalibrationState().state, metrics());
  const r = run(state, 1, undefined);
  assert.equal(r.state.phase, 'positioning');
  assert.equal(r.state.issue, 'no-person');
});

test('calibration never rejects a posture; persistent shoulder asymmetry gives screening advice', () => {
  const samples = (tilt: number) =>
    Array.from({ length: 60 }, () => ({ shoulderWidth: 0.35, neckVerticalRatio: 0.3, tiltSignedDeg: tilt }));
  assert.equal(finishCalibration(samples(0).slice(0, 5)).failure, 'too-few-samples');

  const level = finishCalibration(samples(-4));
  assert.ok(level.baseline);
  assert.equal(level.advisory, undefined);

  const uneven = finishCalibration(samples(12));
  assert.ok(uneven.baseline, "an uneven posture is still recorded as the student's own baseline");
  assert.equal(uneven.advisory?.shoulderAsymmetryDeg, 12);
  assert.equal(advisoryFromBaseline(uneven.baseline!, 8)?.shoulderAsymmetryDeg, 12);
  assert.equal(advisoryFromBaseline(level.baseline!, 8), undefined);
});

test('front calibration records the iris distance with the baseline', () => {
  const state = toSampling(startCalibrationState('front').state, metrics(), 62);
  const r = run(state, 3.2, metrics(), 62);
  const completed = r.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.view, 'front');
  assert.equal(completed.baseline.eyeDistanceCm, 62);
});

test('side calibration: framing needs ear, shoulder and hip, baseline stores the angles', () => {
  assert.equal(checkFraming(metrics(), 'side'), 'no-person');
  assert.equal(checkFraming(sideMetrics({ bodyHeight: 0.2 }), 'side'), 'too-far');
  assert.equal(checkFraming(sideMetrics({ bodyHeight: 1.2 }), 'side'), 'too-close');
  assert.equal(checkFraming(sideMetrics(), 'side'), undefined);

  const state = toSampling(startCalibrationState('side').state, sideMetrics());
  assert.equal(state.phase, 'sampling');
  const r = run(state, 3.2, sideMetrics());
  const completed = r.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.view, 'side');
  assert.ok(Math.abs((completed.baseline.neckAngleDeg ?? 0) - 15) < 1e-9);
  assert.ok(Math.abs((completed.baseline.trunkAngleDeg ?? 0) - 5) < 1e-9);
});

test('side calibration restarts when the neck angle moves', () => {
  const state = toSampling(startCalibrationState('side').state, sideMetrics());
  const moved = run(state, 1.2, (i) => sideMetrics({ neckAngleDeg: i < 30 ? 15 : 30 }));
  assert.ok(moved.events.some((e) => e.type === 'restarted'));
  assert.equal(moved.state.restarts, 1);
});

test('side view: slouched recording goes back to the countdown, then fails', () => {
  const slouched = sideMetrics({ neckAngleDeg: 40 });
  let state: CalibrationState = { ...startCalibrationState('side').state, levelChecked: true };

  let r = run(toSampling(state, slouched), 3.2, slouched);
  assert.ok(!r.events.some((e) => e.type === 'completed'), 'a slouched posture is not saved');
  assert.ok(voices(r.events).includes('calib-sit-up'));
  assert.equal(r.state.phase, 'countdown');
  assert.equal(r.state.restarts, 1);
  assert.equal(r.state.samples.length, 0);

  state = r.state;
  for (let i = 0; i < CFG.maxRestarts; i++) {
    r = run(toSampling(state, slouched), 3.2, slouched);
    state = r.state;
  }
  assert.equal(state.phase, 'failed');
  assert.equal(state.failure, 'slouched');
  assert.ok(voices(r.events).includes('calib-sit-up'));
});

test('side view without a level check records any posture', () => {
  const slouched = sideMetrics({ neckAngleDeg: 40 });
  const state = toSampling(startCalibrationState('side').state, slouched);
  const r = run(state, 3.2, slouched);
  const completed = r.events.find((e) => e.type === 'completed');
  assert.ok(completed && completed.type === 'completed');
  assert.equal(completed.baseline.levelChecked, false);
  assert.equal(r.state.phase, 'done');
});

test('each framing problem gets its own voice line, a changed problem is announced sooner', () => {
  const { state } = startCalibrationState();
  // Off-center through the countdown: first prompt right after it ends
  let r = run(state, CFG.countdownSeconds + 0.6, metrics({ centerX: 0.9 }));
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
  const state = toSampling(startCalibrationState().state, metrics());
  const r = run(state, 12, (i) => metrics({ shoulderWidth: Math.floor(i / 10) % 2 ? 0.5 : 0.35 }));
  assert.equal(r.state.failure, 'moving');
  assert.ok(r.events.some((e) => e.type === 'voice' && e.clip === 'calib-moving'));
});

test('display only changes when the countdown second, phase or issue changes', () => {
  const sampling: CalibrationState = { ...startCalibrationState().state, phase: 'sampling', phaseElapsed: 0.2 };
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, phaseElapsed: 0.5 }), false);
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, phaseElapsed: 1.2 }), true);
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, issue: 'too-far' }), true);
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, phase: 'positioning' }), true);
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, restarts: 1 }), true);
  assert.equal(isCalibrationDisplayChanged(sampling, { ...sampling, failure: 'moving' }), true);

  const countdown: CalibrationState = { ...startCalibrationState().state, phaseElapsed: 0.2 };
  assert.equal(isCalibrationDisplayChanged(countdown, { ...countdown, phaseElapsed: 0.7 }), false);
  assert.equal(isCalibrationDisplayChanged(countdown, { ...countdown, phaseElapsed: 1.1 }), true);
  const leveling = startCalibrationState('front', true).state;
  assert.equal(isCalibrationDisplayChanged(leveling, { ...leveling, phaseElapsed: 3 }), false);
  assert.equal(isCalibrationDisplayChanged(leveling, countdown), true);
});

test('advisoryMessage drops the camera-level hint once the level was checked', () => {
  const a = { shoulderAsymmetryDeg: 6 };
  assert.ok(!advisoryMessage(a, true).includes('kiểm tra camera'));
  assert.ok(advisoryMessage(a, false).includes('kiểm tra camera'));
  assert.ok(advisoryMessage(a, true).includes('khám sàng lọc'));
});

test('advisoryMessage supports English', () => {
  const a = { shoulderAsymmetryDeg: 10 };
  assert.match(advisoryMessage(a, false, 'en'), /check that the camera is level/i);
  assert.ok(!advisoryMessage(a, true, 'en').toLowerCase().includes('check that the camera is level'));
  assert.match(advisoryMessage(a, true, 'en'), /screening/i);
});
