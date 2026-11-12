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

/** Where the camera looks at the student from. */
export type CameraView = 'front' | 'side';

/**
 * Sagittal-plane angles, only measurable when the camera sees the student from the side.
 * Angles are in degrees from the vertical; positive = leaning towards where the student faces.
 */
export interface SideMetrics {
  facing: 1 | -1;          // +1 = student faces +x in the image
  neckAngleDeg: number;    // shoulder -> ear line (head/neck forward = larger)
  trunkAngleDeg: number;   // hip -> shoulder line (trunk bent forward = larger)
  bodyHeight: number;      // hip -> ear distance, in image heights (framing)
}

export interface PoseMetrics {
  hasBothShoulders: boolean;      // Both shoulders clearly visible: required for front-view and classroom measurements
  shoulderWidth: number;          // fraction of the image width
  shoulderAngleDeg: number;       // |shoulder line tilt|, true pixel geometry
  shoulderTiltSignedDeg?: number; // + = left shoulder lower in the image; used for camera-tilt offset
  headTiltSignedDeg?: number;     // ear-to-ear line tilt (head side bend), + = left ear lower
  neckVerticalRatio: number;      // nose height above shoulder midpoint / shoulder width
  centerX: number;
  box: BoundingBox;
  side?: SideMetrics;             // present when ear, shoulder and hip of one side are visible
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
  readings?: StudentReadings; // Classroom mode: per-student measurements for the teacher panel
}

export interface StudentReadings {
  hasBaseline: boolean;
  shoulderTiltDeg: number;
  headTiltDeg?: number;
  headHeightPct?: number;
}
