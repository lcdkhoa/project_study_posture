/**
 * Euclidean distance between two points in 2D space.
 */
export function distance2D(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x1 - x2, y1 - y2);
}

/**
 * Calculates angle in degrees of line segment (x1, y1) to (x2, y2) relative to horizontal.
 */
export function angleDegrees(x1: number, y1: number, x2: number, y2: number): number {
  const dy = Math.abs(y1 - y2);
  const dx = Math.abs(x1 - x2);
  return Math.atan2(dy, dx) * (180 / Math.PI);
}

/**
 * Clamps a number between min and max bounds.
 */
export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Signed angle in degrees of the segment relative to horizontal, in (-90, 90).
 * Positive when (x1, y1) sits lower in the image than (x2, y2).
 */
export function signedTiltDegrees(x1: number, y1: number, x2: number, y2: number): number {
  return Math.atan2(y1 - y2, Math.abs(x1 - x2)) * (180 / Math.PI);
}
