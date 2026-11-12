export type CameraFacing = 'user' | 'environment';

export interface CameraPreferences {
  facing: CameraFacing;
  deviceId?: string;
}

/**
 * Builds getUserMedia constraints: an explicit webcam wins over front/back facing.
 * engineering: 720p is enough for pose landmarks and much lighter than 1080p on phones.
 */
export function buildVideoConstraints(prefs: CameraPreferences): MediaTrackConstraints {
  const base: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
  };
  if (prefs.deviceId) {
    return { ...base, deviceId: { exact: prefs.deviceId } };
  }
  return { ...base, facingMode: { ideal: prefs.facing } };
}
