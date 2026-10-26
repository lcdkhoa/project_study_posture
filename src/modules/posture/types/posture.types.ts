import type { AnnotatedPose, PoseMetrics } from '../../vision/types/vision.types.ts';

export type PostureMode = 'personal' | 'classroom';

export interface PostureBaseline {
  calibrated: boolean;
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltOffsetDeg?: number;   // Signed shoulder tilt measured while sitting straight (camera not level)
  calibratedAt?: string;    // ISO timestamp of the calibration
}

export interface PostureThresholds {
  maxShoulderAngle: number;    // deg, default 8
  maxProximityRatio: number;   // %, default 125
  minNeckRatio: number;        // %, default 78
}

export type ViolationKind = 'close' | 'tilt' | 'slouch';

/** A violation that just crossed the delay threshold this frame (rising edge). */
export interface AlertEvent {
  studentId?: string;
  kinds: ViolationKind[];
}

export interface EvaluationResult {
  annotatedPoses: AnnotatedPose[];
  hasViolation: boolean;
  isConfirmedViolation: boolean;
  violationDuration: number;
  reasons: string[];
  violatingStudents: string[];
  violationKinds: ViolationKind[];   // Kinds currently present (confirmed or not)
  newAlerts: AlertEvent[];           // Empty except on the frame an alert fires
  telemetry?: {
    shoulderAngleDeg: number;
    proximityPct: number;
    neckPct: number;
    isTilted: boolean;
    isTooClose: boolean;
    isSlouching: boolean;
  };
}
