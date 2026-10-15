import type { AnnotatedPose, PoseMetrics } from '../../vision/types/vision.types.ts';

export type PostureMode = 'personal' | 'classroom';

export interface PostureBaseline {
  calibrated: boolean;
  shoulderWidth: number;
  neckVerticalRatio: number;
}

export interface PostureThresholds {
  maxShoulderAngle: number;    // deg, default 8
  maxProximityRatio: number;   // %, default 125
  minNeckRatio: number;        // %, default 78
}

export interface EvaluationResult {
  annotatedPoses: AnnotatedPose[];
  hasViolation: boolean;
  isConfirmedViolation: boolean;
  violationDuration: number;
  reasons: string[];
  violatingStudents: string[];
  telemetry?: {
    shoulderAngleDeg: number;
    proximityPct: number;
    neckPct: number;
    isTilted: boolean;
    isTooClose: boolean;
    isSlouching: boolean;
  };
}
