import type { AnnotatedPose, CameraView } from '../../vision/types/vision.types.ts';

export type PostureMode = 'personal' | 'classroom';

export interface PostureBaseline {
  calibrated: boolean;
  view: CameraView;          // Camera placement the baseline was recorded with
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltOffsetDeg?: number;     // Signed shoulder tilt measured while sitting straight (camera not level)
  headTiltOffsetDeg?: number; // Signed ear-line tilt measured while sitting straight
  neckAngleDeg?: number;      // Side view: shoulder-ear angle from vertical while sitting straight
  trunkAngleDeg?: number;     // Side view: hip-shoulder angle from vertical while sitting straight
  eyeDistanceCm?: number;     // Front view: iris-based eye-to-camera distance while sitting straight
  cameraDeviceId?: string;    // Camera the baseline was recorded with
  levelChecked?: boolean;     // The student confirmed the camera was level during calibration
  calibratedAt?: string;      // ISO timestamp of the calibration
}

/**
 * Alert thresholds. See posture-science.ts for where each default comes from.
 */
export interface PostureThresholds {
  maxShoulderAngle: number;    // deg, shoulder line tilt vs calibration
  maxHeadTiltDeg: number;      // deg, head side bend vs calibration
  minHeadHeightPct: number;    // %, front view head drop (relative, experimental)
  maxNeckFlexionDeg: number;   // deg, side view neck flexion vs calibration (RULA)
  maxTrunkFlexionDeg: number;  // deg, side view trunk flexion vs calibration (RULA/REBA)
  maxProximityRatio: number;   // %, face size vs calibration; above it the student leans in close to the book
}

export type ViolationKind = 'close' | 'tilt' | 'slouch';

/** A violation that just crossed the delay threshold this frame (rising edge). */
export interface AlertEvent {
  studentId?: string;
  kinds: ViolationKind[];
}

export type DistanceSource = 'iris' | 'scaled' | 'relative' | 'none';

export interface PostureTelemetry {
  view: CameraView;
  // Lateral (front view)
  shoulderTiltDeg?: number;
  headTiltDeg?: number;
  headHeightPct?: number;
  // Sagittal (side view), change from the calibrated upright posture
  neckFlexionDeg?: number;
  trunkFlexionDeg?: number;
  rulaNeckScore?: 1 | 2 | 3 | 4;
  // Distance (front view)
  eyeDistanceCm?: number;
  proximityPct?: number;
  distanceSource: DistanceSource;
  // Flags
  isTilted: boolean;
  isHeadTilted: boolean;
  isHeadDropped: boolean;
  isNeckFlexed: boolean;
  isTrunkFlexed: boolean;
  isTooClose: boolean;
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
  telemetry?: PostureTelemetry;
}
