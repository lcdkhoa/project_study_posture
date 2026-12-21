import type { EvaluationResult, PostureMode } from '../../modules/posture/types/posture.types.ts';
import type { CameraView } from '../../modules/vision/types/vision.types.ts';
import { DEFAULT_LOCALE, getMessages, type Locale } from '../../modules/i18n/index.ts';

export type StatusTone = 'ok' | 'warn' | 'danger' | 'idle' | 'setup';

export interface StatusInput {
  evalResult: EvaluationResult;
  mode: PostureMode;
  view: CameraView;
  isCalibrated: boolean;
  isPaused: boolean;
  // Personal calibration running: the evaluator returns empty results meanwhile
  isCalibrating: boolean;
}

export interface StatusText {
  tone: StatusTone;
  icon: string;
  title: string;
  detail: string;
}

/**
 * The one-line status shown above the camera: what the student should know right now.
 * Order matters: paused, calibrating, nobody in frame, confirmed alert, warning, not calibrated, fine.
 */
export function describeStatus(
  { evalResult, mode, view, isCalibrated, isPaused, isCalibrating }: StatusInput,
  locale: Locale = DEFAULT_LOCALE
): StatusText {
  const s = getMessages(locale).status;
  const personal = mode === 'personal';

  if (isPaused) {
    return {
      tone: 'idle',
      icon: '⏸',
      title: s.pausedTitle,
      detail: s.pausedDetail,
    };
  }

  if (isCalibrating) {
    return {
      tone: 'setup',
      icon: '',
      title: s.calibratingTitle,
      detail: s.calibratingDetail,
    };
  }

  if (evalResult.annotatedPoses.length === 0) {
    return {
      tone: 'idle',
      icon: '',
      title: personal ? s.noPersonPersonalTitle : s.noPersonClassroomTitle,
      detail: s.noPersonDetail,
    };
  }

  if (evalResult.isConfirmedViolation) {
    return {
      tone: 'danger',
      icon: '',
      title: personal ? s.dangerPersonalTitle : s.dangerClassroomTitle(evalResult.violatingStudents.length),
      detail:
        evalResult.reasons.length > 0 ? s.dangerDetailWithReasons(evalResult.reasons.join(' • ')) : s.dangerDetailGeneric,
    };
  }

  if (evalResult.hasViolation) {
    return {
      tone: 'warn',
      icon: '',
      title: s.warnTitle,
      detail: evalResult.reasons.join(' • '),
    };
  }

  if (personal && !isCalibrated) {
    // Without the student's own upright posture most measurements are unavailable
    return {
      tone: 'setup',
      icon: '',
      title: s.uncalibratedTitle,
      detail: view === 'side' ? s.uncalibratedSideDetail : s.uncalibratedFrontDetail,
    };
  }

  return {
    tone: 'ok',
    icon: '',
    title: personal ? s.okPersonalTitle : s.okClassroomTitle,
    detail: personal ? s.okPersonalDetail : s.okClassroomDetail,
  };
}
