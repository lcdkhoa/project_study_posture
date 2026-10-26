export interface NormalizedLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface BoundingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PoseMetrics {
  shoulderWidth: number;
  shoulderAngleDeg: number;
  shoulderTiltSignedDeg?: number; // + = left shoulder lower in the image; used for camera-tilt offset
  neckVerticalRatio: number;
  centerX: number;
  box: BoundingBox;
}

export interface DetectedPose {
  landmarks: NormalizedLandmark[];
  metrics: PoseMetrics;
}

export interface AnnotatedPose extends DetectedPose {
  isViolating: boolean;
  isWarning?: boolean;
  label: string;
  studentId?: string;
  reasons?: string[];
}
