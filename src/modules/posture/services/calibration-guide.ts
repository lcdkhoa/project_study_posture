import type { PoseMetrics } from '../../vision/types/vision.types.ts';
import type { PostureBaseline } from '../types/posture.types.ts';
import type { AlertClipKey } from './alert-phrases.ts';

/**
 * Guided calibration state machine (pure, frame-driven):
 *   positioning -> sampling -> done -> idle
 *        |             |
 *        +-> failed <--+
 * positioning: wait until the student is framed well (and the spoken instruction has ended).
 * sampling: collect metrics for sampleSeconds; restart if the student moves.
 * At the end the sample is sanity-checked (not slouching, shoulders roughly level).
 */

export type CalibrationPhase = 'idle' | 'positioning' | 'sampling' | 'done' | 'failed';
export type FramingIssue = 'no-person' | 'off-center' | 'too-far' | 'too-close';
export type CalibrationFailure = 'not-framed' | 'moving' | 'slouching' | 'tilted' | 'too-few-samples';

export interface CalibrationSampleMetrics {
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltSignedDeg: number;
}

export interface CalibrationState {
  phase: CalibrationPhase;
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
  // Sanity limits for an upright posture
  minUprightNeckRatio: number;
  maxLevelTiltDeg: number;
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
  minUprightNeckRatio: 0.38,
  maxLevelTiltDeg: 7,
};

export type CalibrationEvent =
  | { type: 'voice'; clip: AlertClipKey }
  | { type: 'restarted' }
  | { type: 'completed'; baseline: PostureBaseline }
  | { type: 'failed'; failure: CalibrationFailure };

export const IDLE_CALIBRATION: CalibrationState = {
  phase: 'idle',
  phaseElapsed: 0,
  stableFor: 0,
  missingFor: 0,
  sinceRetryPrompt: 0,
  samples: [],
  restarts: 0,
};

export function startCalibrationState(): { state: CalibrationState; events: CalibrationEvent[] } {
  return {
    state: { ...IDLE_CALIBRATION, phase: 'positioning' },
    events: [{ type: 'voice', clip: 'calib-start' }],
  };
}

export function isCalibrationActive(state: CalibrationState): boolean {
  return state.phase === 'positioning' || state.phase === 'sampling';
}

/**
 * Is the student placed well enough to calibrate?
 */
export function checkFraming(metrics: PoseMetrics | undefined): FramingIssue | undefined {
  if (!metrics) return 'no-person';
  if (metrics.centerX < 0.25 || metrics.centerX > 0.75) return 'off-center';
  if (metrics.shoulderWidth < 0.14) return 'too-far';
  if (metrics.shoulderWidth > 0.65) return 'too-close';
  return undefined;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function toSample(m: PoseMetrics): CalibrationSampleMetrics {
  return {
    shoulderWidth: m.shoulderWidth,
    neckVerticalRatio: m.neckVerticalRatio,
    tiltSignedDeg: m.shoulderTiltSignedDeg ?? 0,
  };
}

function hasMoved(samples: CalibrationSampleMetrics[], next: CalibrationSampleMetrics, cfg: CalibrationConfig): boolean {
  if (samples.length < 8) return false;
  const w = mean(samples.map((s) => s.shoulderWidth));
  const n = mean(samples.map((s) => s.neckVerticalRatio));
  return Math.abs(next.shoulderWidth - w) / w > cfg.maxWidthDeviation || Math.abs(next.neckVerticalRatio - n) > cfg.maxNeckDeviation;
}

/**
 * Validates the collected samples and builds the personal baseline.
 */
export function finishCalibration(
  samples: CalibrationSampleMetrics[],
  cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG,
  now: Date = new Date()
): { baseline?: PostureBaseline; failure?: CalibrationFailure } {
  if (samples.length < 10) return { failure: 'too-few-samples' };

  const neck = mean(samples.map((s) => s.neckVerticalRatio));
  const tilt = mean(samples.map((s) => s.tiltSignedDeg));
  if (neck < cfg.minUprightNeckRatio) return { failure: 'slouching' };
  if (Math.abs(tilt) > cfg.maxLevelTiltDeg) return { failure: 'tilted' };

  return {
    baseline: {
      calibrated: true,
      shoulderWidth: mean(samples.map((s) => s.shoulderWidth)),
      neckVerticalRatio: neck,
      tiltOffsetDeg: tilt,
      calibratedAt: now.toISOString(),
    },
  };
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
  slouching: 'slouch',
  tilted: 'tilt',
};

function fail(state: CalibrationState, failure: CalibrationFailure, events: CalibrationEvent[]): CalibrationState {
  events.push({ type: 'failed', failure }, { type: 'voice', clip: FAILURE_CLIPS[failure] });
  return { ...state, phase: 'failed', phaseElapsed: 0, failure };
}

/**
 * Advances the calibration by one frame.
 */
export function stepCalibration(
  state: CalibrationState,
  metrics: PoseMetrics | undefined,
  dt: number,
  cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG
): { state: CalibrationState; events: CalibrationEvent[] } {
  const events: CalibrationEvent[] = [];

  if (state.phase === 'done') {
    const phaseElapsed = state.phaseElapsed + dt;
    return {
      state: phaseElapsed >= cfg.doneDisplaySeconds ? { ...IDLE_CALIBRATION, baseline: state.baseline } : { ...state, phaseElapsed },
      events,
    };
  }
  if (state.phase === 'idle' || state.phase === 'failed') {
    return { state, events };
  }

  if (state.phase === 'positioning') {
    const issue = checkFraming(metrics);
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
  const issue = checkFraming(metrics);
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

  const sample = toSample(metrics);
  if (hasMoved(state.samples, sample, cfg)) {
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

  const result = finishCalibration(samples, cfg);
  if (!result.baseline) {
    return { state: fail({ ...state, samples }, result.failure ?? 'too-few-samples', events), events };
  }
  events.push({ type: 'completed', baseline: result.baseline }, { type: 'voice', clip: 'calib-done' });
  return {
    state: { ...state, phase: 'done', phaseElapsed: 0, samples, baseline: result.baseline },
    events,
  };
}

/**
 * Seconds left in the sampling countdown (3, 2, 1).
 */
export function calibrationCountdown(state: CalibrationState, cfg: CalibrationConfig = DEFAULT_CALIBRATION_CONFIG): number {
  return Math.max(1, Math.ceil(cfg.sampleSeconds - state.phaseElapsed));
}

export const FRAMING_HINTS: Record<FramingIssue, string> = {
  'no-person': 'Chưa thấy em. Hãy ngồi vào giữa khung nét đứt, thấy rõ đầu và hai vai.',
  'off-center': 'Dịch vào giữa khung nét đứt một chút.',
  'too-far': 'Em ngồi xa quá, nhích lại gần camera hơn.',
  'too-close': 'Em ngồi gần quá, lùi ra xa camera hơn.',
};

export const FAILURE_MESSAGES: Record<CalibrationFailure, string> = {
  'not-framed': 'Không thấy rõ em trong khung hình. Kiểm tra ánh sáng, ngồi vào giữa khung rồi thử lại.',
  'too-few-samples': 'Không đủ hình để đo. Ngồi yên trong khung hình rồi thử lại.',
  moving: 'Em cử động nhiều quá. Ngồi yên 3 giây rồi thử lại.',
  slouching: 'Có vẻ em đang cúi đầu. Ngồi thẳng lưng, nhìn thẳng màn hình rồi thử lại.',
  tilted: 'Hai vai đang lệch nhiều. Ngồi cân hai vai và đặt máy cho thẳng rồi thử lại.',
};
