import { distance2D } from '../../../lib/math-utils.ts';
import type { NormalizedLandmark } from '../types/vision.types.ts';

/**
 * Camera-to-eye distance from the size of the iris (pinhole camera model).
 *
 * The horizontal visible iris diameter is nearly constant across people,
 * about 11.7 mm (MediaPipe Iris, Google Research 2020), so
 *   distance = focalLengthPx * IRIS_DIAMETER_MM / irisDiameterPx
 * For a laptop webcam sitting on the screen bezel this approximates the eye-to-screen distance.
 */
export const IRIS_DIAMETER_MM = 11.7;

// Face Landmarker iris rings (4 points each, around the iris centres 468 and 473)
export const IRIS_RINGS = [
  [469, 470, 471, 472],
  [474, 475, 476, 477],
] as const;

// Used only until the focal length is calibrated with a ruler; webcams commonly sit around 60-78 deg
export const ASSUMED_HORIZONTAL_FOV_DEG = 60;

/**
 * Iris diameter in pixels: the longer of the two diameters of each ring
 * (eyelids can cover the top and bottom of the iris, never its full width),
 * averaged over the eyes that are found.
 */
export function irisDiameterPx(
  faceLandmarks: NormalizedLandmark[],
  imageWidth: number,
  imageHeight: number
): number | undefined {
  const diameters: number[] = [];
  for (const ring of IRIS_RINGS) {
    const pts = ring.map((i) => faceLandmarks[i]);
    if (pts.some((p) => !p)) continue;
    const [a, b, c, d] = pts.map((p) => ({ x: p.x * imageWidth, y: p.y * imageHeight }));
    const diameter = Math.max(distance2D(a.x, a.y, c.x, c.y), distance2D(b.x, b.y, d.x, d.y));
    if (diameter > 0) diameters.push(diameter);
  }
  if (diameters.length === 0) return undefined;
  return diameters.reduce((s, v) => s + v, 0) / diameters.length;
}

/** Focal length in pixels for a camera with the given horizontal field of view. */
export function focalLengthFromFov(imageWidth: number, horizontalFovDeg: number = ASSUMED_HORIZONTAL_FOV_DEG): number {
  return imageWidth / 2 / Math.tan((horizontalFovDeg * Math.PI) / 360);
}

/** Focal length in pixels from one ruler measurement at a known distance. */
export function focalLengthFromKnownDistance(irisPx: number, knownDistanceCm: number): number {
  return (irisPx * knownDistanceCm * 10) / IRIS_DIAMETER_MM;
}

export function distanceCmFromIris(irisPx: number, focalPx: number): number {
  if (irisPx <= 0) return Infinity;
  return (focalPx * IRIS_DIAMETER_MM) / irisPx / 10;
}

/**
 * Distance from the apparent shoulder width when the iris is not visible:
 * image size is inversely proportional to distance, so d = d0 * w0 / w.
 */
export function distanceCmFromScale(baselineDistanceCm: number, baselineShoulderWidth: number, shoulderWidth: number): number {
  if (shoulderWidth <= 0) return Infinity;
  return (baselineDistanceCm * baselineShoulderWidth) / shoulderWidth;
}
