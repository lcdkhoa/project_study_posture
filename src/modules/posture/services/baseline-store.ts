import type { PostureBaseline } from '../types/posture.types.ts';
import type { SavedBaseline, SystemSettings } from '../../settings/settings-schema.ts';
import type { CameraView } from '../../vision/types/vision.types.ts';

export const DEFAULT_BASELINE: PostureBaseline = {
  calibrated: false,
  view: 'front',
  shoulderWidth: 0.35,
  neckVerticalRatio: 0.56,
  tiltOffsetDeg: 0,
};

/**
 * The saved baseline that fits the current camera placement and camera, or an uncalibrated
 * default. A baseline from another camera is ignored: lens and framing differ, so its
 * shoulder width and distance would mis-scale every measurement.
 */
export function selectBaseline(
  saved: SystemSettings['personalBaselines'],
  view: CameraView,
  activeDeviceId?: string
): PostureBaseline {
  const entry = saved[view];
  const sameCamera = !entry?.cameraDeviceId || !activeDeviceId || entry.cameraDeviceId === activeDeviceId;
  if (entry && sameCamera) return { calibrated: true, ...entry };
  return { ...DEFAULT_BASELINE, view };
}

/**
 * A baseline's eye distance in cm was computed with the focal ratio in effect at calibration.
 * When the ruler step changes that ratio, the stored cm must move with it, or the iris ratio
 * against live readings would be off by old/new and give a false "too close".
 */
export function rescaleEyeDistance(baseline: SavedBaseline, oldFocalRatio: number, newFocalRatio: number): SavedBaseline {
  if (baseline.eyeDistanceCm === undefined || !(oldFocalRatio > 0) || !(newFocalRatio > 0)) return baseline;
  return { ...baseline, eyeDistanceCm: (baseline.eyeDistanceCm * newFocalRatio) / oldFocalRatio };
}
