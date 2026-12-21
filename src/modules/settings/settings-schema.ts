import { DEFAULT_THRESHOLDS } from '../posture/services/posture-science.ts';
import type { PostureThresholds } from '../posture/types/posture.types.ts';
import type { CameraView } from '../vision/types/vision.types.ts';
import { DEFAULT_LOCALE, isLocale, type Locale } from '../i18n/types.ts';

export interface SystemSettings {
  language: Locale;              // Giao diện & giọng nói ('vi' | 'en')
  thresholds: PostureThresholds; // Ngưỡng cảnh báo (nguồn từng ngưỡng: posture-science.ts)
  cameraView: CameraView;        // Camera đặt chính diện hay bên hông
  detectionDelaySeconds: number; // Độ trễ xác nhận vi phạm (3, 5, 7s)
  soundAlertEnabled: boolean;    // Bật/tắt âm thanh cảnh báo
  speechAlertEnabled: boolean;   // Bật/tắt giọng đọc tiếng Việt
  mirrorCamera: boolean;         // Trạng thái lật gương camera
  alertVolume: number;           // Âm lượng cảnh báo (0 - 1)
  cameraFacing: 'user' | 'environment'; // Camera trước / sau
  cameraDeviceId?: string;       // Webcam đã chọn (laptop có nhiều camera)
  cameraFocalRatios: Record<string, number>; // Tiêu cự / bề rộng ảnh đo bằng thước, theo deviceId (không phụ thuộc độ phân giải)
  personalBaselines: PersonalBaselines; // Tư thế chuẩn đã hiệu chuẩn, mỗi vị trí camera một mốc (chế độ Cá nhân)
}

export type PersonalBaselines = Record<CameraView, SavedBaseline | null>;

/** A settings change: `personalBaselines` may name only the views it changes. */
export type SettingsPatch = Omit<Partial<SystemSettings>, 'personalBaselines'> & {
  personalBaselines?: Partial<PersonalBaselines>;
};

export interface SavedBaseline {
  view: CameraView;
  shoulderWidth: number;
  neckVerticalRatio: number;
  tiltOffsetDeg: number;
  headTiltOffsetDeg?: number;
  neckAngleDeg?: number;
  trunkAngleDeg?: number;
  eyeDistanceCm?: number;
  cameraDeviceId?: string; // Camera the baseline was recorded with
  levelChecked?: boolean;  // The student confirmed the camera was level
  calibratedAt: string;
}

export const DEFAULT_SETTINGS: SystemSettings = {
  language: DEFAULT_LOCALE,
  thresholds: { ...DEFAULT_THRESHOLDS },
  cameraView: 'front',
  detectionDelaySeconds: 3,
  soundAlertEnabled: true,
  speechAlertEnabled: true,
  mirrorCamera: true,
  alertVolume: 0.8,
  cameraFacing: 'user',
  cameraFocalRatios: {},
  personalBaselines: { front: null, side: null },
};

function clampNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

// engineering: a phone has a handful of cameras; the cap keeps stored settings small
const MAX_FOCAL_ENTRIES = 20;

// Allowed range of every threshold
const THRESHOLD_LIMITS: Record<keyof PostureThresholds, [number, number]> = {
  maxShoulderAngle: [1, 45],
  maxHeadTiltDeg: [1, 45],
  minHeadHeightPct: [10, 100],
  maxNeckFlexionDeg: [5, 60],
  maxTrunkFlexionDeg: [5, 60],
  maxProximityRatio: [100, 300],
};

/**
 * A complete, current-format baseline, or undefined. Baselines saved before the
 * aspect-ratio fix have no `view` and must be recorded again.
 */
export function sanitizeBaseline(input: unknown): SavedBaseline | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const b = input as Record<string, unknown>;
  const view = b.view === 'front' || b.view === 'side' ? b.view : undefined;
  const shoulderWidth = clampNumber(b.shoulderWidth, 0.001, 1);
  const neckVerticalRatio = clampNumber(b.neckVerticalRatio, -3, 3);
  const tiltOffsetDeg = clampNumber(b.tiltOffsetDeg, -45, 45);
  const calibratedAt = typeof b.calibratedAt === 'string' && !Number.isNaN(Date.parse(b.calibratedAt)) ? b.calibratedAt : undefined;
  if (!view || shoulderWidth === undefined || neckVerticalRatio === undefined || tiltOffsetDeg === undefined || !calibratedAt) {
    return undefined;
  }
  const baseline: SavedBaseline = { view, shoulderWidth, neckVerticalRatio, tiltOffsetDeg, calibratedAt };
  const headTiltOffsetDeg = clampNumber(b.headTiltOffsetDeg, -45, 45);
  const neckAngleDeg = clampNumber(b.neckAngleDeg, -90, 90);
  const trunkAngleDeg = clampNumber(b.trunkAngleDeg, -90, 90);
  const eyeDistanceCm = clampNumber(b.eyeDistanceCm, 5, 300);
  if (headTiltOffsetDeg !== undefined) baseline.headTiltOffsetDeg = headTiltOffsetDeg;
  if (eyeDistanceCm !== undefined) baseline.eyeDistanceCm = eyeDistanceCm;
  if (typeof b.cameraDeviceId === 'string' && b.cameraDeviceId.length <= 256) baseline.cameraDeviceId = b.cameraDeviceId;
  if (typeof b.levelChecked === 'boolean') baseline.levelChecked = b.levelChecked;
  if (view === 'side') {
    // A side baseline is useless without its angles
    if (neckAngleDeg === undefined || trunkAngleDeg === undefined) return undefined;
    baseline.neckAngleDeg = neckAngleDeg;
    baseline.trunkAngleDeg = trunkAngleDeg;
  }
  return baseline;
}

/**
 * Keeps only known keys with valid types, so a malformed request body
 * cannot corrupt the stored settings.
 */
export function sanitizeSettingsPatch(input: unknown): SettingsPatch {
  if (!input || typeof input !== 'object') return {};
  const raw = input as Record<string, unknown>;
  const patch: SettingsPatch = {};

  if (raw.thresholds && typeof raw.thresholds === 'object') {
    const t = raw.thresholds as Record<string, unknown>;
    const thresholds: Partial<PostureThresholds> = {};
    for (const [key, [min, max]] of Object.entries(THRESHOLD_LIMITS) as [keyof PostureThresholds, [number, number]][]) {
      const value = clampNumber(t[key], min, max);
      if (value !== undefined) thresholds[key] = value;
    }
    patch.thresholds = thresholds as PostureThresholds;
  }

  if (isLocale(raw.language)) patch.language = raw.language;
  if (raw.cameraView === 'front' || raw.cameraView === 'side') patch.cameraView = raw.cameraView;
  if (raw.cameraFocalRatios && typeof raw.cameraFocalRatios === 'object' && !Array.isArray(raw.cameraFocalRatios)) {
    // Focal length in image widths: about 0.87 for a 60 deg webcam; one entry per camera, few cameras per device
    const ratios: Record<string, number> = {};
    for (const [id, value] of Object.entries(raw.cameraFocalRatios as Record<string, unknown>)) {
      if (Object.keys(ratios).length >= MAX_FOCAL_ENTRIES) break;
      if (id.length === 0 || id.length > 256) continue;
      const focal = clampNumber(value, 0.2, 5);
      if (focal !== undefined) ratios[id] = focal;
    }
    patch.cameraFocalRatios = ratios;
  }

  const delay = clampNumber(raw.detectionDelaySeconds, 1, 30);
  if (delay !== undefined) patch.detectionDelaySeconds = delay;
  const volume = clampNumber(raw.alertVolume, 0, 1);
  if (volume !== undefined) patch.alertVolume = volume;

  for (const key of ['soundAlertEnabled', 'speechAlertEnabled', 'mirrorCamera'] as const) {
    if (typeof raw[key] === 'boolean') patch[key] = raw[key] as boolean;
  }
  if (raw.cameraFacing === 'user' || raw.cameraFacing === 'environment') {
    patch.cameraFacing = raw.cameraFacing;
  }
  if (typeof raw.cameraDeviceId === 'string' && raw.cameraDeviceId.length <= 256) {
    patch.cameraDeviceId = raw.cameraDeviceId;
  }

  if (raw.personalBaselines && typeof raw.personalBaselines === 'object') {
    const pb = raw.personalBaselines as Record<string, unknown>;
    const baselines: Partial<PersonalBaselines> = {};
    for (const view of ['front', 'side'] as const) {
      if (pb[view] === null) {
        baselines[view] = null;
      } else if (pb[view] !== undefined) {
        // Only a complete baseline recorded for this very view is stored; a partial one would mis-scale every measurement
        const baseline = sanitizeBaseline(pb[view]);
        baselines[view] = baseline && baseline.view === view ? baseline : null;
      }
    }
    patch.personalBaselines = baselines;
  }

  return patch;
}

/**
 * Applies a patch: top-level keys replace, `thresholds` merge key by key and
 * `personalBaselines` merge view by view (`{ side: null }` leaves `front` alone).
 */
export function mergeSettings(current: SystemSettings, patch: SettingsPatch): SystemSettings {
  return {
    ...current,
    ...patch,
    thresholds: { ...current.thresholds, ...(patch.thresholds ?? {}) },
    personalBaselines: { ...current.personalBaselines, ...(patch.personalBaselines ?? {}) },
  };
}

export const SETTINGS_STORAGE_KEY = 'posture-guard.settings.v1';

/**
 * Turns the raw localStorage string into valid settings: defaults for missing
 * or corrupt data, otherwise defaults merged with the sanitized stored values.
 */
export function parseStoredSettings(raw: string | null): SystemSettings {
  const defaults: SystemSettings = {
    ...DEFAULT_SETTINGS,
    thresholds: { ...DEFAULT_SETTINGS.thresholds },
    personalBaselines: { ...DEFAULT_SETTINGS.personalBaselines },
    cameraFocalRatios: {},
  };
  if (raw === null) return defaults;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }
  const patch = sanitizeSettingsPatch(parsed);
  return mergeSettings(defaults, patch);
}
