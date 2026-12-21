import type { CameraView, PoseMetrics } from '../../vision/types/vision.types.ts';
import type { PostureBaseline } from '../types/posture.types.ts';
import type { AlertClipKey } from './alert-phrases.ts';
import { median } from './posture-evaluator-core.ts';
import { DEFAULT_LOCALE, type Locale } from '../../i18n/types.ts';

/**
 * Guided calibration state machine (pure, frame-driven), usable by a student alone:
 * every step is spoken and the countdowns tick, so the screen need not be visible.
 *
 *   leveling -> countdown -> positioning -> sampling -> done -> idle
 *                   ^                          |
 *                   +---- (side, slouched, restarts < max) ----+
 *   positioning -> failed('not-framed')   sampling -> failed('moving' | 'slouched' | 'too-few-samples')
 *
 * leveling (phones with a tilt sensor): wait until the phone stands straight (roll within
 *   maxRollDeg); skipped when the sensor reports nothing. If the phone is still tilted after
 *   positioningTimeoutSeconds, calibration goes on without the level check (levelChecked false,
 *   levelSkipped true) instead of failing: the student can still calibrate, and the results that
 *   need a level phone (front shoulder advice, side "clearly bent" refusal) treat it as unchecked.
 * countdown: time for the student to walk back to the seat while the instruction plays; ticks
 *   each second once the instruction has ended.
 * positioning: wait until the student is framed well.
 * sampling: collect metrics for sampleSeconds (ticks each second); restart if the student moves.
 * The result is the student's own upright posture; every later measurement is a change from it.
 * Front view: calibration cannot tell whether the student really sat upright, so it never rejects
 * a posture; it only reports a shoulder asymmetry that persists while sitting straight (screening advice).
 * Side view on a level phone: the angles are measured from the true vertical, so a clearly bent
 * neck or trunk is refused (it would make a slouch the reference).
 */

export type CalibrationPhase = 'idle' | 'leveling' | 'countdown' | 'positioning' | 'sampling' | 'done' | 'failed';
export type FramingIssue = 'no-person' | 'off-center' | 'too-far' | 'too-close';
export type CalibrationFailure = 'not-framed' | 'moving' | 'slouched' | 'too-few-samples';

export interface CalibrationSampleMetrics {
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltSignedDeg: number;
  headTiltSignedDeg?: number;
  neckAngleDeg?: number;
  trunkAngleDeg?: number;
  eyeDistanceCm?: number;
}

/** Shoulders still uneven while the student sits straight: worth a check by the school nurse. */
export interface CalibrationAdvisory {
  shoulderAsymmetryDeg: number;
}

export interface CalibrationState {
  phase: CalibrationPhase;
  view: CameraView;
  phaseElapsed: number;      // seconds spent in the current phase
  stableFor: number;         // seconds framing (positioning) or the phone (leveling) has been OK
  missingFor: number;        // seconds without a usable pose (sampling) or tilt reading (leveling)
  sinceRetryPrompt: number;  // seconds since the last voice prompt
  promptedIssue?: FramingIssue; // issue the last framing prompt was about
  samples: CalibrationSampleMetrics[];
  restarts: number;
  levelChecked: boolean;     // the tilt sensor confirmed the phone stood straight
  levelSkipped: boolean;     // the phone stayed tilted until the leveling timeout; went on unchecked
  issue?: FramingIssue;
  failure?: CalibrationFailure;
  baseline?: PostureBaseline;
  advisory?: CalibrationAdvisory;
}

export interface CalibrationConfig {
  minPositioningSeconds: number; // short pause before the first framing prompt
  stableSeconds: number;
  positioningTimeoutSeconds: number;
  sampleSeconds: number;
  maxRestarts: number;
  retryPromptEverySeconds: number;
  changedIssuePromptSeconds: number; // a different problem may be announced sooner
  doneDisplaySeconds: number;
  // Movement tolerance while sampling
  maxWidthDeviation: number;     // relative
  maxNeckDeviation: number;      // absolute ratio units
  maxAngleDeviationDeg: number;  // side view angles
  // Shoulder tilt (deg) that is still there while sitting straight -> screening advice
  asymmetryAdvisoryDeg: number;
  // Phone level check (tilt sensor)
  maxRollDeg: number;
  levelStableSeconds: number;
  noSensorSeconds: number;
  countdownSeconds: number;
  countdownTickFromSeconds: number; // no ticks while the instruction is being spoken
  // Side view on a level phone: a recording above these is a slouch, not an upright posture
  maxUprightNeckDeg: number;
  maxUprightTrunkDeg: number;
}

export const DEFAULT_CALIBRATION_CONFIG: CalibrationConfig = {
  // The instruction is now spoken during the countdown, so framing prompts may start almost at once
  minPositioningSeconds: 0.5,
  stableSeconds: 1,
  positioningTimeoutSeconds: 25,
  sampleSeconds: 3,
  maxRestarts: 3,
  retryPromptEverySeconds: 8,
  changedIssuePromptSeconds: 3,
  doneDisplaySeconds: 2.5,
  maxWidthDeviation: 0.12,
  maxNeckDeviation: 0.1,
  maxAngleDeviationDeg: 6,
  asymmetryAdvisoryDeg: 8,
  // engineering, reason in CALIBRATION_SOURCES.maxRollDeg (posture-science.ts): a 3 deg roll shifts
  // the measured shoulder line by only 3 deg, well under the 8 deg asymmetry advice
  maxRollDeg: 3,
  // engineering: half a second of steady readings filters out the hand still letting go of the phone
  levelStableSeconds: 0.5,
  // engineering: phones report motion many times a second; 1.5 s of silence means no usable
  // sensor (laptop, permission refused, phone lying flat), so the check is skipped, never blocking
  noSensorSeconds: 1.5,
  // engineering, reason in CALIBRATION_SOURCES.countdownSeconds: the calib-start instruction is
  // spoken for about 5.4 s; the countdown outlasts it so the first framing prompt never cuts it
  // off, and it is also the time to put the phone down, walk back and sit
  countdownSeconds: 7,
  // engineering: ticks start only once the instruction has ended (ticks at 5 s and 6 s), so they
  // never sound over the spoken words
  countdownTickFromSeconds: 5,
  // engineering, NOT a RULA value (reason in CALIBRATION_SOURCES.maxUprightNeckDeg). The side view
  // measures the shoulder->ear line from the vertical in the 2D image. RULA scores neck flexion
  // relative to the trunk, so this camera angle also includes any forward lean of the trunk and
  // cannot be compared with RULA's bands directly. 30 deg is a group-chosen limit for "clearly
  // bent" that leaves room for looking down at the notebook while sitting straight; it must be
  // checked on a real phone with students looking down at their notebooks
  maxUprightNeckDeg: 30,
  // engineering (reason in CALIBRATION_SOURCES.maxUprightTrunkDeg): the hip->shoulder line from the
  // vertical in the 2D image. 20 deg is borrowed from the edge of RULA's 0-20 deg trunk band
  // (McAtamney & Corlett, 1993) as a group-chosen limit for "clearly bent", not a validated
  // upright threshold; it must also be checked with real students
  maxUprightTrunkDeg: 20,
};

// 3 seconds of samples on a slow laptop (about 2 frames per second) is still enough
export const MIN_CALIBRATION_SAMPLES = 6;

export type CalibrationEvent =
  | { type: 'voice'; clip: AlertClipKey }
  | { type: 'tick' }      // one second has passed in a countdown or the recording
  | { type: 'level-ok' }  // the phone now stands straight
  | { type: 'restarted' }
  | { type: 'completed'; baseline: PostureBaseline; advisory?: CalibrationAdvisory }
  | { type: 'failed'; failure: CalibrationFailure };

export const IDLE_CALIBRATION: CalibrationState = {
  phase: 'idle',
  view: 'front',
  phaseElapsed: 0,
  stableFor: 0,
  missingFor: 0,
  sinceRetryPrompt: 0,
  samples: [],
  restarts: 0,
  levelChecked: false,
  levelSkipped: false,
};

/**
 * With a tilt sensor the phone is leveled first; without one the countdown starts at once.
 */
export function startCalibrationState(
  view: CameraView = 'front',
  hasTiltSensor = false
): { state: CalibrationState; events: CalibrationEvent[] } {
  if (hasTiltSensor) {
    // No prompt has been given yet: the first "stand the phone up" may come as soon as it is due
    return { state: { ...IDLE_CALIBRATION, view, phase: 'leveling', sinceRetryPrompt: Infinity }, events: [] };
  }
  return {
    state: { ...IDLE_CALIBRATION, view, phase: 'countdown' },
    events: [{ type: 'voice', clip: 'calib-start' }],
  };
}

/** A helper can start the recording at once instead of waiting for the student to walk back. */
export function skipCountdown(state: CalibrationState): CalibrationState {
  return state.phase === 'countdown' ? { ...state, phase: 'positioning', phaseElapsed: 0 } : state;
}

export function isCalibrationActive(state: CalibrationState): boolean {
  return (
    state.phase === 'leveling' ||
    state.phase === 'countdown' ||
    state.phase === 'positioning' ||
    state.phase === 'sampling'
  );
}

/**
 * Is the student placed well enough to calibrate?
 * Front: head and both shoulders fill the guide box. Side: ear, shoulder and hip are all visible.
 */
export function checkFraming(metrics: PoseMetrics | undefined, view: CameraView = 'front'): FramingIssue | undefined {
  if (!metrics) return 'no-person';
  if (view === 'side') {
    if (!metrics.side) return 'no-person';
    if (metrics.centerX < 0.2 || metrics.centerX > 0.8) return 'off-center';
    if (metrics.side.bodyHeight < 0.35) return 'too-far';
    if (metrics.side.bodyHeight > 0.95) return 'too-close';
    return undefined;
  }
  if (metrics.centerX < 0.25 || metrics.centerX > 0.75) return 'off-center';
  if (metrics.shoulderWidth < 0.14) return 'too-far';
  if (metrics.shoulderWidth > 0.65) return 'too-close';
  return undefined;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function toSample(m: PoseMetrics, eyeDistanceCm?: number): CalibrationSampleMetrics {
  return {
    shoulderWidth: m.shoulderWidth,
    neckVerticalRatio: m.neckVerticalRatio,
    tiltSignedDeg: m.shoulderTiltSignedDeg ?? 0,
    headTiltSignedDeg: m.headTiltSignedDeg,
    neckAngleDeg: m.side?.neckAngleDeg,
    trunkAngleDeg: m.side?.trunkAngleDeg,
    eyeDistanceCm,
  };
}

function defined(values: (number | undefined)[]): number[] {
  return values.filter((v): v is number => v !== undefined && Number.isFinite(v));
}

function hasMoved(
  samples: CalibrationSampleMetrics[],
  next: CalibrationSampleMetrics,
  view: CameraView,
  cfg: CalibrationConfig
): boolean {
  if (samples.length < 8) return false;
  if (view === 'side') {
    const neck = mean(defined(samples.map((s) => s.neckAngleDeg)));
    const trunk = mean(defined(samples.map((s) => s.trunkAngleDeg)));
    return (
      Math.abs((next.neckAngleDeg ?? neck) - neck) > cfg.maxAngleDeviationDeg ||
      Math.abs((next.trunkAngleDeg ?? trunk) - trunk) > cfg.maxAngleDeviationDeg
    );
  }
  const w = mean(samples.map((s) => s.shoulderWidth));
  const n = mean(samples.map((s) => s.neckVerticalRatio));
  return Math.abs(next.shoulderWidth - w) / w > cfg.maxWidthDeviation || Math.abs(next.neckVerticalRatio - n) > cfg.maxNeckDeviation;
}

/**
 * Builds the personal baseline from the collected samples.
 */
export function finishCalibration(
  samples: CalibrationSampleMetrics[],
  view: CameraView = 'front',
  cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG,
  now: Date = new Date()
): { baseline?: PostureBaseline; failure?: CalibrationFailure; advisory?: CalibrationAdvisory } {
  if (samples.length < MIN_CALIBRATION_SAMPLES) return { failure: 'too-few-samples' };

  const tilt = mean(samples.map((s) => s.tiltSignedDeg));
  const headTilts = defined(samples.map((s) => s.headTiltSignedDeg));
  const eyeDistances = defined(samples.map((s) => s.eyeDistanceCm));
  const neckAngles = defined(samples.map((s) => s.neckAngleDeg));
  const trunkAngles = defined(samples.map((s) => s.trunkAngleDeg));

  const baseline: PostureBaseline = {
    calibrated: true,
    view,
    shoulderWidth: mean(samples.map((s) => s.shoulderWidth)),
    neckVerticalRatio: mean(samples.map((s) => s.neckVerticalRatio)),
    tiltOffsetDeg: tilt,
    headTiltOffsetDeg: headTilts.length >= MIN_CALIBRATION_SAMPLES ? mean(headTilts) : undefined,
    calibratedAt: now.toISOString(),
  };

  if (view === 'side') {
    if (neckAngles.length < MIN_CALIBRATION_SAMPLES || trunkAngles.length < MIN_CALIBRATION_SAMPLES) {
      return { failure: 'too-few-samples' };
    }
    baseline.neckAngleDeg = mean(neckAngles);
    baseline.trunkAngleDeg = mean(trunkAngles);
    return { baseline };
  }

  if (eyeDistances.length >= 3) baseline.eyeDistanceCm = median(eyeDistances);
  const advisory = Math.abs(tilt) > cfg.asymmetryAdvisoryDeg ? { shoulderAsymmetryDeg: Math.abs(tilt) } : undefined;
  return { baseline, advisory };
}

/** Voice line that tells the student how to fix each framing problem. */
export const FRAMING_CLIPS: Record<FramingIssue, AlertClipKey> = {
  'no-person': 'calib-retry',
  'off-center': 'calib-center',
  'too-far': 'calib-too-far',
  'too-close': 'calib-too-close',
};

const FAILURE_CLIPS: Record<CalibrationFailure, AlertClipKey> = {
  'not-framed': 'calib-retry',
  'too-few-samples': 'calib-retry',
  moving: 'calib-moving',
  slouched: 'calib-sit-up',
};

/**
 * One tick each time a whole second (from `fromSecond` on) passes, except on the frame that ends the phase.
 */
function pushSecondTick(
  prevElapsed: number,
  nextElapsed: number,
  phaseSeconds: number,
  events: CalibrationEvent[],
  fromSecond = 1
): void {
  const second = Math.floor(nextElapsed);
  if (nextElapsed < phaseSeconds && second >= fromSecond && second > Math.floor(prevElapsed)) events.push({ type: 'tick' });
}

/** Countdown start: the instruction (or the reason for a retry) is spoken while the student sits down. */
function toCountdown(state: CalibrationState, clip: AlertClipKey, events: CalibrationEvent[]): CalibrationState {
  events.push({ type: 'voice', clip });
  return {
    ...state,
    phase: 'countdown',
    phaseElapsed: 0,
    stableFor: 0,
    missingFor: 0,
    sinceRetryPrompt: 0,
    promptedIssue: undefined,
    samples: [],
    issue: undefined,
  };
}

function isSlouched(baseline: PostureBaseline, cfg: CalibrationConfig): boolean {
  return (
    (baseline.neckAngleDeg ?? 0) > cfg.maxUprightNeckDeg || (baseline.trunkAngleDeg ?? 0) > cfg.maxUprightTrunkDeg
  );
}

function fail(state: CalibrationState, failure: CalibrationFailure, events: CalibrationEvent[]): CalibrationState {
  events.push({ type: 'failed', failure }, { type: 'voice', clip: FAILURE_CLIPS[failure] });
  return { ...state, phase: 'failed', phaseElapsed: 0, failure };
}

/**
 * Advances the calibration by one frame.
 * `eyeDistanceCm` is the live iris measurement (front view), recorded with the baseline.
 * `rollDeg` is the phone's roll from the tilt sensor (undefined when there is no reading).
 */
export function stepCalibration(
  state: CalibrationState,
  metrics: PoseMetrics | undefined,
  dt: number,
  cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG,
  eyeDistanceCm?: number,
  rollDeg?: number
): { state: CalibrationState; events: CalibrationEvent[] } {
  const events: CalibrationEvent[] = [];
  const view = state.view;

  if (state.phase === 'done') {
    const phaseElapsed = state.phaseElapsed + dt;
    return {
      state:
        phaseElapsed >= cfg.doneDisplaySeconds
          ? { ...IDLE_CALIBRATION, view, baseline: state.baseline, advisory: state.advisory }
          : { ...state, phaseElapsed },
      events,
    };
  }
  if (state.phase === 'idle' || state.phase === 'failed') {
    return { state, events };
  }

  if (state.phase === 'leveling') {
    const phaseElapsed = state.phaseElapsed + dt;
    const hasReading = rollDeg !== undefined && Number.isFinite(rollDeg);
    const isLevel = hasReading && Math.abs(rollDeg) <= cfg.maxRollDeg;
    const missingFor = hasReading ? 0 : state.missingFor + dt;
    const stableFor = isLevel ? state.stableFor + dt : 0;

    if (missingFor >= cfg.noSensorSeconds) {
      // No usable sensor: the level cannot be checked, but calibration must not be blocked
      return { state: toCountdown({ ...state, levelChecked: false }, 'calib-start', events), events };
    }
    if (stableFor >= cfg.levelStableSeconds) {
      events.push({ type: 'level-ok' });
      return { state: toCountdown({ ...state, levelChecked: true }, 'calib-start', events), events };
    }
    if (phaseElapsed >= cfg.positioningTimeoutSeconds) {
      // Never block a student who cannot stand the phone up: go on without the level check
      return {
        state: toCountdown({ ...state, levelChecked: false, levelSkipped: true }, 'calib-start', events),
        events,
      };
    }

    // Tilted: ask to stand the phone up once the level check had its chance, then every few seconds
    let sinceRetryPrompt = state.sinceRetryPrompt + dt;
    if (hasReading && !isLevel && phaseElapsed >= cfg.levelStableSeconds && sinceRetryPrompt >= cfg.retryPromptEverySeconds) {
      events.push({ type: 'voice', clip: 'calib-level' });
      sinceRetryPrompt = 0;
    }
    return { state: { ...state, phaseElapsed, stableFor, missingFor, sinceRetryPrompt }, events };
  }

  if (state.phase === 'countdown') {
    const phaseElapsed = state.phaseElapsed + dt;
    // Counts on through the countdown so the first framing prompt does not talk over the instruction
    const sinceRetryPrompt = state.sinceRetryPrompt + dt;
    if (phaseElapsed >= cfg.countdownSeconds) {
      return { state: { ...state, phase: 'positioning', phaseElapsed: 0, stableFor: 0, sinceRetryPrompt }, events };
    }
    pushSecondTick(state.phaseElapsed, phaseElapsed, cfg.countdownSeconds, events, cfg.countdownTickFromSeconds);
    return { state: { ...state, phaseElapsed, sinceRetryPrompt }, events };
  }

  if (state.phase === 'positioning') {
    const issue = checkFraming(metrics, view);
    const phaseElapsed = state.phaseElapsed + dt;
    let sinceRetryPrompt = state.sinceRetryPrompt + dt;
    let promptedIssue = state.promptedIssue;
    const stableFor = issue ? 0 : state.stableFor + dt;

    if (phaseElapsed >= cfg.positioningTimeoutSeconds) {
      return { state: fail({ ...state, issue }, 'not-framed', events), events };
    }

    // Once the instruction has played, say what to fix: repeat every few seconds,
    // sooner when the problem changes (e.g. from too far to too close)
    const promptDue =
      sinceRetryPrompt >= cfg.retryPromptEverySeconds ||
      (issue !== promptedIssue && sinceRetryPrompt >= cfg.changedIssuePromptSeconds);
    if (issue && phaseElapsed >= cfg.minPositioningSeconds && promptDue) {
      events.push({ type: 'voice', clip: FRAMING_CLIPS[issue] });
      sinceRetryPrompt = 0;
      promptedIssue = issue;
    }

    if (!issue && stableFor >= cfg.stableSeconds && phaseElapsed >= cfg.minPositioningSeconds) {
      events.push({ type: 'voice', clip: 'calib-hold' });
      return {
        state: { ...state, phase: 'sampling', phaseElapsed: 0, stableFor, missingFor: 0, samples: [], issue: undefined },
        events,
      };
    }

    return { state: { ...state, phaseElapsed, stableFor, sinceRetryPrompt, promptedIssue, issue }, events };
  }

  // sampling
  const issue = checkFraming(metrics, view);
  if (issue || !metrics) {
    const missingFor = state.missingFor + dt;
    if (missingFor > 0.5) {
      // Student left the frame: go back to positioning without counting a restart
      events.push({ type: 'restarted' });
      return {
        state: { ...state, phase: 'positioning', phaseElapsed: cfg.minPositioningSeconds, stableFor: 0, missingFor: 0, samples: [], issue },
        events,
      };
    }
    const phaseElapsed = state.phaseElapsed + dt;
    pushSecondTick(state.phaseElapsed, phaseElapsed, cfg.sampleSeconds, events);
    return { state: { ...state, missingFor, phaseElapsed }, events };
  }

  const sample = toSample(metrics, eyeDistanceCm);
  if (hasMoved(state.samples, sample, view, cfg)) {
    if (state.restarts >= cfg.maxRestarts) {
      return { state: fail(state, 'moving', events), events };
    }
    events.push({ type: 'restarted' });
    return {
      state: { ...state, phaseElapsed: 0, missingFor: 0, samples: [], restarts: state.restarts + 1 },
      events,
    };
  }

  const samples = [...state.samples, sample];
  const phaseElapsed = state.phaseElapsed + dt;
  if (phaseElapsed < cfg.sampleSeconds) {
    pushSecondTick(state.phaseElapsed, phaseElapsed, cfg.sampleSeconds, events);
    return { state: { ...state, samples, phaseElapsed, missingFor: 0 }, events };
  }

  const result = finishCalibration(samples, view, cfg);
  if (!result.baseline) {
    return { state: fail({ ...state, samples }, result.failure ?? 'too-few-samples', events), events };
  }

  // Angles from the vertical are only trustworthy on a level phone
  if (view === 'side' && state.levelChecked && isSlouched(result.baseline, cfg)) {
    if (state.restarts >= cfg.maxRestarts) {
      return { state: fail({ ...state, samples: [] }, 'slouched', events), events };
    }
    events.push({ type: 'restarted' });
    return { state: toCountdown({ ...state, restarts: state.restarts + 1 }, 'calib-sit-up', events), events };
  }

  const baseline: PostureBaseline = { ...result.baseline, levelChecked: state.levelChecked };
  events.push(
    { type: 'completed', baseline, advisory: result.advisory },
    { type: 'voice', clip: 'calib-done' }
  );
  return {
    state: { ...state, phase: 'done', phaseElapsed: 0, samples, baseline, advisory: result.advisory },
    events,
  };
}

/**
 * Seconds left in the walk-back countdown (7..1) or the recording (3, 2, 1).
 */
export function calibrationCountdown(state: CalibrationState, cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG): number {
  const total = state.phase === 'countdown' ? cfg.countdownSeconds : cfg.sampleSeconds;
  return Math.max(1, Math.ceil(total - state.phaseElapsed));
}

/**
 * Does the screen need to re-render between two calibration states?
 * Frame-by-frame progress lives in a ref; the UI only shows the phase, issue, failure,
 * restart count and the whole-second countdowns. The live roll reading is not part of the state.
 */
export function isCalibrationDisplayChanged(prev: CalibrationState, next: CalibrationState): boolean {
  if (prev.phase !== next.phase || prev.issue !== next.issue || prev.failure !== next.failure || prev.restarts !== next.restarts) {
    return true;
  }
  const counting = next.phase === 'sampling' || next.phase === 'countdown';
  return counting && calibrationCountdown(prev) !== calibrationCountdown(next);
}

export const FRAMING_HINTS: Record<CameraView, Record<FramingIssue, string>> = {
  front: {
    'no-person': 'Chưa thấy em. Hãy ngồi vào giữa khung nét đứt, thấy rõ đầu và hai vai.',
    'off-center': 'Dịch vào giữa khung nét đứt một chút.',
    'too-far': 'Em ngồi xa quá, nhích lại gần camera hơn.',
    'too-close': 'Em ngồi gần quá, lùi ra xa camera hơn.',
  },
  side: {
    'no-person': 'Chưa thấy rõ tai, vai và hông của em. Đặt camera ngang hông, cách khoảng 1–2 m, thấy cả nửa người trên.',
    'off-center': 'Dời camera để em nằm giữa khung hình.',
    'too-far': 'Camera xa quá, dời camera lại gần em hơn.',
    'too-close': 'Camera gần quá, dời camera ra xa để thấy cả đầu và hông.',
  },
};

export const FRAMING_HINTS_EN: Record<CameraView, Record<FramingIssue, string>> = {
  front: {
    'no-person': 'Cannot see you yet. Sit inside the dashed guide with your head and both shoulders visible.',
    'off-center': 'Move slightly toward the center of the dashed guide.',
    'too-far': "You're too far away. Move a little closer to the camera.",
    'too-close': "You're too close. Move a little farther from the camera.",
  },
  side: {
    'no-person':
      'Cannot clearly see your ear, shoulder, and hip. Place the camera at hip height, 1–2 m away, showing your upper body.',
    'off-center': 'Adjust the camera so you are centered in the frame.',
    'too-far': 'Camera is too far away. Move it closer.',
    'too-close': 'Camera is too close. Move it back so your head and hip are visible.',
  },
};

export function getFramingHint(view: CameraView, issue: FramingIssue, locale: Locale = DEFAULT_LOCALE): string {
  return (locale === 'en' ? FRAMING_HINTS_EN : FRAMING_HINTS)[view][issue];
}

export const FAILURE_MESSAGES: Record<CalibrationFailure, string> = {
  slouched: 'Em đang cúi khi ghi. Ngồi thẳng lưng rồi thử lại.',
  'not-framed': 'Không thấy rõ em trong khung hình. Kiểm tra ánh sáng, ngồi vào giữa khung rồi thử lại.',
  'too-few-samples': 'Không đủ hình để đo. Ngồi yên trong khung hình rồi thử lại.',
  moving: 'Em cử động nhiều quá. Ngồi yên 3 giây rồi thử lại.',
};

export const FAILURE_MESSAGES_EN: Record<CalibrationFailure, string> = {
  slouched: 'You were leaning forward while recording. Sit up straight and try again.',
  'not-framed': 'Could not see you clearly in frame. Check lighting, sit centered, and try again.',
  'too-few-samples': 'Not enough frames captured. Sit still inside the frame and try again.',
  moving: 'You moved too much. Hold still for 3 seconds and try again.',
};

export function getFailureMessage(failure: CalibrationFailure, locale: Locale = DEFAULT_LOCALE): string {
  return (locale === 'en' ? FAILURE_MESSAGES_EN : FAILURE_MESSAGES)[failure];
}

/** The advisory follows from a saved front-view baseline, so it does not need to be stored. */
export function advisoryFromBaseline(baseline: PostureBaseline, asymmetryAdvisoryDeg: number): CalibrationAdvisory | undefined {
  if (!baseline.calibrated || baseline.view !== 'front') return undefined;
  const tilt = Math.abs(baseline.tiltOffsetDeg ?? 0);
  return tilt > asymmetryAdvisoryDeg ? { shoulderAsymmetryDeg: tilt } : undefined;
}

/**
 * Screening advice, not a diagnosis: shoulder-height difference is associated with adolescent
 * idiopathic scoliosis (Yan et al., Front. Pediatr. 2020) and screening uses the forward bend
 * test (AAOS/SRS/POSNA/AAP statement, 2016). A camera that is not level gives the same reading.
 */
export function advisoryMessage(
  advisory: CalibrationAdvisory,
  levelChecked: boolean,
  locale: Locale = DEFAULT_LOCALE
): string {
  if (locale === 'en') {
    const levelHint = levelChecked ? '' : 'Please check that the camera is level. ';
    return (
      `While sitting upright, your shoulder line still tilts by about ${advisory.shoulderAsymmetryDeg.toFixed(0)}°. ` +
      levelHint +
      'If the camera is level and your shoulders remain uneven, consider asking a school nurse ' +
      'for a spine screening (Adam forward bend test). This app cannot diagnose scoliosis.'
    );
  }
  const levelHint = levelChecked ? '' : 'Hãy kiểm tra camera có đặt thẳng không. ';
  return (
    `Khi ngồi thẳng, đường vai của em vẫn nghiêng khoảng ${advisory.shoulderAsymmetryDeg.toFixed(0)}°. ` +
    levelHint +
    'Nếu camera thẳng mà vai vẫn lệch, nên nhờ nhân viên y tế trường ' +
    'khám sàng lọc cột sống (nghiệm pháp cúi người Adam). Ứng dụng không chẩn đoán được cong vẹo cột sống.'
  );
}
