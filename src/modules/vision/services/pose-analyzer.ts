import { distance2D, angleDegrees, signedTiltDegrees, clamp } from '../../../lib/math-utils.ts';
import type {
  NormalizedLandmark,
  PoseMetrics,
  BoundingBox,
  AnnotatedPose,
} from '../types/vision.types.ts';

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

/**
 * Analyzes key geometric features from 33 MediaPipe pose landmarks.
 * Pure math function with zero DOM/Canvas dependencies.
 */
export function analyzeSinglePose(landmarks: NormalizedLandmark[]): PoseMetrics | null {
  if (!landmarks || landmarks.length < 13) return null;

  const nose = landmarks[0];
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];

  if (!nose || !leftShoulder || !rightShoulder) return null;

  // Visibility threshold check
  if (
    (leftShoulder.visibility !== undefined && leftShoulder.visibility < 0.4) ||
    (rightShoulder.visibility !== undefined && rightShoulder.visibility < 0.4)
  ) {
    return null;
  }

  // 1. Shoulder Width
  const shoulderWidth = distance2D(leftShoulder.x, leftShoulder.y, rightShoulder.x, rightShoulder.y);
  if (shoulderWidth < 0.04) return null; // Too small / noise / too far

  // 2. Shoulder Tilt Angle
  const shoulderAngleDeg = angleDegrees(leftShoulder.x, leftShoulder.y, rightShoulder.x, rightShoulder.y);
  const shoulderTiltSignedDeg = signedTiltDegrees(leftShoulder.x, leftShoulder.y, rightShoulder.x, rightShoulder.y);

  // 3. Intrinsic Neck Vertical Ratio
  const midShoulderX = (leftShoulder.x + rightShoulder.x) / 2;
  const midShoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const verticalHeadToShoulder = midShoulderY - nose.y;
  const neckVerticalRatio = calculateIntrinsicNeckRatio(verticalHeadToShoulder, shoulderWidth);

  // 4. Bounding Box around upper body for multi-student tagging
  const xs = [nose.x, leftShoulder.x, rightShoulder.x];
  const ys = [nose.y, leftShoulder.y, rightShoulder.y];
  const pad = shoulderWidth * 0.45;

  const box: BoundingBox = {
    minX: clamp(Math.min(...xs) - pad * 0.6, 0.01, 0.99),
    maxX: clamp(Math.max(...xs) + pad * 0.6, 0.01, 0.99),
    minY: clamp(Math.min(...ys) - pad * 0.7, 0.01, 0.99),
    maxY: clamp(Math.max(...ys) + pad * 0.9, 0.01, 0.99),
  };

  return {
    shoulderWidth,
    shoulderAngleDeg,
    shoulderTiltSignedDeg,
    neckVerticalRatio,
    centerX: midShoulderX,
    box,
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
