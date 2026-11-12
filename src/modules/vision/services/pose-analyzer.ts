import { distance2D, angleDegrees, signedTiltDegrees, clamp } from '../../../lib/math-utils.ts';
import type {
  NormalizedLandmark,
  PoseMetrics,
  BoundingBox,
  SideMetrics,
} from '../types/vision.types.ts';

// MediaPipe Pose landmark indices (https://ai.google.dev/mediapipe/solutions/vision/pose_landmarker)
export const LM = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
} as const;

const MIN_SHOULDER_VISIBILITY = 0.4;
const MIN_SIDE_VISIBILITY = 0.5;
const MIN_EAR_VISIBILITY = 0.5;
const MIN_SIDE_BODY_HEIGHT = 0.15; // image heights from ear to hip
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Calculates the intrinsic scale-invariant neck vertical ratio.
 */
export function calculateIntrinsicNeckRatio(
  verticalHeadToShoulder: number,
  shoulderWidth: number
): number {
  if (shoulderWidth <= 0) return 0;
  return verticalHeadToShoulder / shoulderWidth;
}

function visible(p: NormalizedLandmark | undefined, min: number): p is NormalizedLandmark {
  return !!p && (p.visibility === undefined || p.visibility >= min);
}

/**
 * Angle in degrees of the segment from -> to measured from the vertical (pointing up).
 * Positive when `to` lies on the side the student faces. Inputs are pixel-proportional.
 */
export function angleFromVerticalDeg(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  facing: 1 | -1
): number {
  return Math.atan2(facing * (toX - fromX), fromY - toY) * RAD_TO_DEG;
}

/**
 * Sagittal angles from the body side nearest to the camera (ear, shoulder, hip).
 * Returns undefined unless the whole chain is clearly visible.
 */
export function analyzeSideView(landmarks: NormalizedLandmark[], aspect: number = 1): SideMetrics | undefined {
  const nose = landmarks[LM.nose];
  if (!nose) return undefined;

  const chains = [
    [LM.leftEar, LM.leftShoulder, LM.leftHip],
    [LM.rightEar, LM.rightShoulder, LM.rightHip],
  ].map((idx) => {
    const pts = idx.map((i) => landmarks[i]);
    const score = Math.min(...pts.map((p) => p?.visibility ?? 1));
    return { pts, score };
  });
  const best = chains[0].score >= chains[1].score ? chains[0] : chains[1];
  if (best.score < MIN_SIDE_VISIBILITY || best.pts.some((p) => !p)) return undefined;

  const [ear, shoulder, hip] = best.pts as NormalizedLandmark[];
  // In profile the nose is always ahead of the ear, which tells which way the student faces
  const facing: 1 | -1 = nose.x >= ear.x ? 1 : -1;

  const earX = ear.x * aspect;
  const shX = shoulder.x * aspect;
  const hipX = hip.x * aspect;

  const bodyHeight = distance2D(earX, ear.y, hipX, hip.y);
  if (bodyHeight < MIN_SIDE_BODY_HEIGHT) return undefined; // Too small or collapsed points

  return {
    facing,
    neckAngleDeg: angleFromVerticalDeg(shX, shoulder.y, earX, ear.y, facing),
    trunkAngleDeg: angleFromVerticalDeg(hipX, hip.y, shX, shoulder.y, facing),
    bodyHeight,
  };
}

/**
 * Analyzes key geometric features from 33 MediaPipe pose landmarks.
 * `aspect` = image width / height. Landmarks are normalized separately on each axis,
 * so x is scaled by the aspect ratio before measuring any angle.
 * Pure math function with zero DOM/Canvas dependencies.
 */
export function analyzeSinglePose(landmarks: NormalizedLandmark[], aspect: number = 1): PoseMetrics | null {
  if (!landmarks || landmarks.length < 13) return null;

  const nose = landmarks[LM.nose];
  const leftShoulder = landmarks[LM.leftShoulder];
  const rightShoulder = landmarks[LM.rightShoulder];

  if (!nose || !leftShoulder || !rightShoulder) return null;

  const side = landmarks.length > LM.rightHip ? analyzeSideView(landmarks, aspect) : undefined;
  const shouldersVisible =
    visible(leftShoulder, MIN_SHOULDER_VISIBILITY) && visible(rightShoulder, MIN_SHOULDER_VISIBILITY);

  // 1. Shoulder Width (pixel-proportional, in image heights)
  const lx = leftShoulder.x * aspect;
  const rx = rightShoulder.x * aspect;
  const shoulderSpan = distance2D(lx, leftShoulder.y, rx, rightShoulder.y);
  const shoulderWidth = shoulderSpan / aspect;

  // A front measurement needs both shoulders; a side one needs ear-shoulder-hip
  const frontOk = shouldersVisible && shoulderWidth >= 0.04;
  if (!frontOk && !side) return null;

  // 2. Shoulder Tilt Angle
  const shoulderAngleDeg = angleDegrees(lx, leftShoulder.y, rx, rightShoulder.y);
  const shoulderTiltSignedDeg = signedTiltDegrees(lx, leftShoulder.y, rx, rightShoulder.y);

  // 3. Head side bend from the ear-to-ear line
  const leftEar = landmarks[LM.leftEar];
  const rightEar = landmarks[LM.rightEar];
  const headTiltSignedDeg =
    visible(leftEar, MIN_EAR_VISIBILITY) && visible(rightEar, MIN_EAR_VISIBILITY)
      ? signedTiltDegrees(leftEar.x * aspect, leftEar.y, rightEar.x * aspect, rightEar.y)
      : undefined;

  // 4. Intrinsic Neck Vertical Ratio
  const midShoulderX = (leftShoulder.x + rightShoulder.x) / 2;
  const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const verticalHeadToShoulder = midShoulderY - nose.y;
  const neckVerticalRatio = calculateIntrinsicNeckRatio(verticalHeadToShoulder, shoulderSpan);

  // 5. Bounding Box around upper body for multi-student tagging
  const xs = [nose.x, leftShoulder.x, rightShoulder.x];
  const ys = [nose.y, leftShoulder.y, rightShoulder.y];
  const pad = Math.max(shoulderWidth, side ? (side.bodyHeight / aspect) * 0.4 : 0) * 0.45;

  const box: BoundingBox = {
    minX: clamp(Math.min(...xs) - pad * 0.6, 0.01, 0.99),
    maxX: clamp(Math.max(...xs) + pad * 0.6, 0.01, 0.99),
    minY: clamp(Math.min(...ys) - pad * 0.7, 0.01, 0.99),
    maxY: clamp(Math.max(...ys) + pad * 0.9, 0.01, 0.99),
  };

  return {
    hasBothShoulders: frontOk,
    shoulderWidth,
    shoulderAngleDeg,
    shoulderTiltSignedDeg,
    headTiltSignedDeg,
    neckVerticalRatio,
    centerX: midShoulderX,
    box,
    side,
  };
}

/**
 * Sorts students from left to right on screen, respecting camera mirror state.
 */
export function sortStudentsLeftToRight<T extends { metrics: { centerX: number } }>(
  poses: T[],
  isMirrored: boolean
): T[] {
  return [...poses].sort((a, b) => {
    const ax = isMirrored ? 1 - a.metrics.centerX : a.metrics.centerX;
    const bx = isMirrored ? 1 - b.metrics.centerX : b.metrics.centerX;
    return ax - bx;
  });
}
