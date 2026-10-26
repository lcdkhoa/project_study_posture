import { JsonFileAdapter } from '../adapters/json-file-adapter.ts';
import { resolveDataPath } from '../data-dir.ts';
import { DEFAULT_THRESHOLDS } from '../../posture/services/posture-science.ts';
import type { SavedBaseline, SystemSettings } from '../types/storage.types.ts';
import type { PostureThresholds } from '../../posture/types/posture.types.ts';

export const DEFAULT_SETTINGS: SystemSettings = {
  thresholds: { ...DEFAULT_THRESHOLDS },
  cameraView: 'front',
  detectionDelaySeconds: 3,
  soundAlertEnabled: true,
  speechAlertEnabled: true,
  mirrorCamera: true,
  alertVolume: 0.8,
  cameraFacing: 'user',
  largeView: false,
};

function clampNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

// Allowed range of every threshold
const THRESHOLD_LIMITS: Record<keyof PostureThresholds, [number, number]> = {
  maxShoulderAngle: [1, 45],
  maxHeadTiltDeg: [1, 45],
  minHeadHeightPct: [10, 100],
  maxNeckFlexionDeg: [5, 60],
  maxTrunkFlexionDeg: [5, 60],
  minEyeDistanceCm: [10, 120],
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
 * cannot corrupt settings.json.
 */
export function sanitizeSettingsPatch(input: unknown): Partial<SystemSettings> {
  if (!input || typeof input !== 'object') return {};
  const raw = input as Record<string, unknown>;
  const patch: Partial<SystemSettings> = {};

  if (raw.thresholds && typeof raw.thresholds === 'object') {
    const t = raw.thresholds as Record<string, unknown>;
    const thresholds: Partial<PostureThresholds> = {};
    for (const [key, [min, max]] of Object.entries(THRESHOLD_LIMITS) as [keyof PostureThresholds, [number, number]][]) {
      const value = clampNumber(t[key], min, max);
      if (value !== undefined) thresholds[key] = value;
    }
    patch.thresholds = thresholds as PostureThresholds;
  }

  if (raw.cameraView === 'front' || raw.cameraView === 'side') patch.cameraView = raw.cameraView;
  if (raw.cameraFocalRatio === null) {
    patch.cameraFocalRatio = null;
  } else {
    // Focal length in image widths: about 0.87 for a 60 deg webcam
    const focal = clampNumber(raw.cameraFocalRatio, 0.2, 5);
    if (focal !== undefined) patch.cameraFocalRatio = focal;
  }

  const delay = clampNumber(raw.detectionDelaySeconds, 1, 30);
  if (delay !== undefined) patch.detectionDelaySeconds = delay;
  const volume = clampNumber(raw.alertVolume, 0, 1);
  if (volume !== undefined) patch.alertVolume = volume;

  for (const key of ['soundAlertEnabled', 'speechAlertEnabled', 'mirrorCamera', 'largeView'] as const) {
    if (typeof raw[key] === 'boolean') patch[key] = raw[key] as boolean;
  }
  if (raw.cameraFacing === 'user' || raw.cameraFacing === 'environment') {
    patch.cameraFacing = raw.cameraFacing;
  }
  if (typeof raw.cameraDeviceId === 'string' && raw.cameraDeviceId.length <= 256) {
    patch.cameraDeviceId = raw.cameraDeviceId;
  }

  if (raw.personalBaseline === null) {
    patch.personalBaseline = null;
  } else {
    // Only a complete baseline is stored; a partial one would mis-scale every measurement
    const baseline = sanitizeBaseline(raw.personalBaseline);
    if (baseline) patch.personalBaseline = baseline;
  }

  return patch;
}

export class SettingsRepository {
  private customPath?: string;

  constructor(filePath?: string) {
    this.customPath = filePath;
  }

  private get filePath(): string {
    return this.customPath ?? resolveDataPath('settings.json');
  }

  async getSettings(): Promise<SystemSettings> {
    const stored = await JsonFileAdapter.readJson<Partial<SystemSettings>>(this.filePath, DEFAULT_SETTINGS);
    // Fill in keys added in newer versions
    const merged: SystemSettings = {
      ...DEFAULT_SETTINGS,
      ...stored,
      thresholds: { ...DEFAULT_SETTINGS.thresholds, ...(stored.thresholds || {}) },
    };
    // Drop keys of older versions and baselines in the old format
    for (const key of Object.keys(merged.thresholds)) {
      if (!(key in DEFAULT_SETTINGS.thresholds)) delete (merged.thresholds as unknown as Record<string, unknown>)[key];
    }
    if (merged.personalBaseline) merged.personalBaseline = sanitizeBaseline(merged.personalBaseline) ?? null;
    return merged;
  }

  async updateSettings(partial: Partial<SystemSettings>): Promise<SystemSettings> {
    const current = await this.getSettings();
    const updated: SystemSettings = {
      ...current,
      ...partial,
      thresholds: {
        ...current.thresholds,
        ...(partial.thresholds || {}),
      },
    };
    await JsonFileAdapter.writeJson<SystemSettings>(this.filePath, updated);
    return updated;
  }
}

export const defaultSettingsRepo = new SettingsRepository();
