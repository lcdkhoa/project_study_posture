import type { EvaluationResult, PostureMode } from '../../modules/posture/types/posture.types.ts';
import type { CameraView } from '../../modules/vision/types/vision.types.ts';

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
export function describeStatus({ evalResult, mode, view, isCalibrated, isPaused, isCalibrating }: StatusInput): StatusText {
  const personal = mode === 'personal';

  if (isPaused) {
    return {
      tone: 'idle',
      icon: '⏸',
      title: 'Đang tạm dừng',
      detail: 'Máy không đo và không cảnh báo. Bấm Tiếp tục để học tiếp.',
    };
  }

  if (isCalibrating) {
    return {
      tone: 'setup',
      icon: '🎯',
      title: 'ĐANG HIỆU CHUẨN',
      detail: 'Làm theo hướng dẫn trên màn hình',
    };
  }

  if (evalResult.annotatedPoses.length === 0) {
    return {
      tone: 'idle',
      icon: '👀',
      title: personal ? 'CHƯA THẤY HỌC SINH' : 'CHƯA THẤY HỌC SINH NÀO',
      detail: 'Hãy ngồi vào giữa khung hình, thấy rõ đầu và hai vai',
    };
  }

  if (evalResult.isConfirmedViolation) {
    return {
      tone: 'danger',
      icon: '🚨',
      title: personal
        ? 'CẢNH BÁO TƯ THẾ SAI!'
        : `PHÁT HIỆN ${evalResult.violatingStudents.length} HỌC SINH NGỒI SAI!`,
      detail:
        evalResult.reasons.length > 0
          ? evalResult.reasons.join(' • ') + ' — Hãy ngồi thẳng lưng lên!'
          : 'Hãy chỉnh lại tư thế ngồi!',
    };
  }

  if (evalResult.hasViolation) {
    return {
      tone: 'warn',
      icon: '⚠️',
      title: 'Phát hiện lệch tư thế...',
      detail: evalResult.reasons.join(' • '),
    };
  }

  if (personal && !isCalibrated) {
    // Without the student's own upright posture most measurements are unavailable
    return {
      tone: 'setup',
      icon: '🎯',
      title: 'CHƯA HIỆU CHUẨN',
      detail:
        view === 'side'
          ? 'Bấm Hiệu chuẩn để đo góc cúi cổ và gập người'
          : 'Bấm Hiệu chuẩn để đo cúi đầu và so với tư thế ngồi thẳng của em',
    };
  }

  return {
    tone: 'ok',
    icon: '✅',
    title: personal ? 'TƯ THẾ CHUẨN' : 'LỚP HỌC ỔN ĐỊNH',
    detail: personal
      ? 'Tư thế đầu, vai và khoảng cách mắt đang ổn'
      : 'Tất cả học sinh trong khung hình đang giữ tư thế ngồi tốt',
  };
}
