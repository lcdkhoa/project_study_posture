import type { CameraView, PoseMetrics } from '../../vision/types/vision.types.ts';
import type { PostureBaseline } from '../types/posture.types.ts';
import type { AlertClipKey } from './alert-phrases.ts';
import { median } from './posture-evaluator-core.ts';

/**
 * Guided calibration state machine (pure, frame-driven):
 *   positioning -> sampling -> done -> idle
 *        |             |
 *        +-> failed <--+
 * positioning: wait until the student is framed well (and the spoken instruction has ended).
 * sampling: collect metrics for sampleSeconds; restart if the student moves.
 * The result is the student's own upright posture; every later measurement is a change from it.
 * Calibration cannot tell whether the student really sat upright, so it never rejects a posture:
 * it only reports a shoulder asymmetry that persists while sitting straight (screening advice).
 */

export type CalibrationPhase = 'idle' | 'positioning' | 'sampling' | 'done' | 'failed';
export type FramingIssue = 'no-person' | 'off-center' | 'too-far' | 'too-close';
export type CalibrationFailure = 'not-framed' | 'moving' | 'too-few-samples';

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
  stableFor: number;         // seconds framing has been OK (positioning)
  missingFor: number;        // seconds without a usable pose (sampling)
  sinceRetryPrompt: number;  // seconds since the last framing voice prompt
  promptedIssue?: FramingIssue; // issue the last framing prompt was about
  samples: CalibrationSampleMetrics[];
  restarts: number;
  issue?: FramingIssue;
  failure?: CalibrationFailure;
  baseline?: PostureBaseline;
  advisory?: CalibrationAdvisory;
}

export interface CalibrationConfig {
  minPositioningSeconds: number; // let the spoken instruction finish first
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
}

export const DEFAULT_CALIBRATION_CONFIG: CalibrationConfig = {
  minPositioningSeconds: 4.5,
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
};

// 3 seconds of samples on a slow laptop (about 2 frames per second) is still enough
export const MIN_CALIBRATION_SAMPLES = 6;

export type CalibrationEvent =
  | { type: 'voice'; clip: AlertClipKey }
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
};

export function startCalibrationState(view: CameraView = 'front'): { state: CalibrationState; events: CalibrationEvent[] } {
  return {
    state: { ...IDLE_CALIBRATION, view, phase: 'positioning' },
    events: [{ type: 'voice', clip: 'calib-start' }],
  };
}

export function isCalibrationActive(state: CalibrationState): boolean {
  return state.phase === 'positioning' || state.phase === 'sampling';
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
};

function fail(state: CalibrationState, failure: CalibrationFailure, events: CalibrationEvent[]): CalibrationState {
  events.push({ type: 'failed', failure }, { type: 'voice', clip: FAILURE_CLIPS[failure] });
  return { ...state, phase: 'failed', phaseElapsed: 0, failure };
}

/**
 * Advances the calibration by one frame.
 * `eyeDistanceCm` is the live iris measurement (front view), recorded with the baseline.
 */
export function stepCalibration(
  state: CalibrationState,
  metrics: PoseMetrics | undefined,
  dt: number,
  cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG,
  eyeDistanceCm?: number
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
    return { state: { ...state, missingFor, phaseElapsed: state.phaseElapsed + dt }, events };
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
    return { state: { ...state, samples, phaseElapsed, missingFor: 0 }, events };
  }

  const result = finishCalibration(samples, view, cfg);
  if (!result.baseline) {
    return { state: fail({ ...state, samples }, result.failure ?? 'too-few-samples', events), events };
  }
  events.push(
    { type: 'completed', baseline: result.baseline, advisory: result.advisory },
    { type: 'voice', clip: 'calib-done' }
  );
  return {
    state: { ...state, phase: 'done', phaseElapsed: 0, samples, baseline: result.baseline, advisory: result.advisory },
    events,
  };
}

/**
 * Seconds left in the sampling countdown (3, 2, 1).
 */
export function calibrationCountdown(state: CalibrationState, cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG): number {
  return Math.max(1, Math.ceil(cfg.sampleSeconds - state.phaseElapsed));
}

/**
 * Does the screen need to re-render between two calibration states?
 * Frame-by-frame progress lives in a ref; the UI only shows the phase, issue, failure,
 * restart count and the whole-second countdown.
 */
export function isCalibrationDisplayChanged(prev: CalibrationState, next: CalibrationState): boolean {
  if (prev.phase !== next.phase || prev.issue !== next.issue || prev.failure !== next.failure || prev.restarts !== next.restarts) {
    return true;
  }
  return next.phase === 'sampling' && calibrationCountdown(prev) !== calibrationCountdown(next);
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

export const FAILURE_MESSAGES: Record<CalibrationFailure, string> = {
  'not-framed': 'Không thấy rõ em trong khung hình. Kiểm tra ánh sáng, ngồi vào giữa khung rồi thử lại.',
  'too-few-samples': 'Không đủ hình để đo. Ngồi yên trong khung hình rồi thử lại.',
  moving: 'Em cử động nhiều quá. Ngồi yên 3 giây rồi thử lại.',
};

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
export function advisoryMessage(advisory: CalibrationAdvisory, levelChecked: boolean): string {
  const levelHint = levelChecked ? '' : 'Hãy kiểm tra camera có đặt thẳng không. ';
  return (
    `Khi ngồi thẳng, đường vai của em vẫn nghiêng khoảng ${advisory.shoulderAsymmetryDeg.toFixed(0)}°. ` +
    levelHint +
    'Nếu camera thẳng mà vai vẫn lệch, nên nhờ nhân viên y tế trường ' +
    'khám sàng lọc cột sống (nghiệm pháp cúi người Adam). Ứng dụng không chẩn đoán được cong vẹo cột sống.'
  );
}
