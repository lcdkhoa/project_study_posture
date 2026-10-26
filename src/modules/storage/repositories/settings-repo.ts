import { JsonFileAdapter } from '../adapters/json-file-adapter.ts';
import { resolveDataPath } from '../data-dir.ts';
import type { SystemSettings } from '../types/storage.types.ts';

export const DEFAULT_SETTINGS: SystemSettings = {
  thresholds: {
    maxShoulderAngle: 8,
    maxProximityRatio: 125,
    minNeckRatio: 78,
  },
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
    const thresholds: Partial<SystemSettings['thresholds']> = {};
    const angle = clampNumber(t.maxShoulderAngle, 1, 45);
    const proximity = clampNumber(t.maxProximityRatio, 100, 300);
    const neck = clampNumber(t.minNeckRatio, 10, 100);
    if (angle !== undefined) thresholds.maxShoulderAngle = angle;
    if (proximity !== undefined) thresholds.maxProximityRatio = proximity;
    if (neck !== undefined) thresholds.minNeckRatio = neck;
    patch.thresholds = thresholds as SystemSettings['thresholds'];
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
  } else if (raw.personalBaseline && typeof raw.personalBaseline === 'object') {
    const b = raw.personalBaseline as Record<string, unknown>;
    const shoulderWidth = clampNumber(b.shoulderWidth, 0.04, 1);
    const neckVerticalRatio = clampNumber(b.neckVerticalRatio, 0.05, 3);
    const tiltOffsetDeg = clampNumber(b.tiltOffsetDeg, -20, 20);
    const calibratedAt = typeof b.calibratedAt === 'string' && !Number.isNaN(Date.parse(b.calibratedAt)) ? b.calibratedAt : undefined;
    // Only a complete baseline is stored; a partial one would mis-scale every measurement
    if (shoulderWidth !== undefined && neckVerticalRatio !== undefined && tiltOffsetDeg !== undefined && calibratedAt) {
      patch.personalBaseline = { shoulderWidth, neckVerticalRatio, tiltOffsetDeg, calibratedAt };
    }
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
    return {
      ...DEFAULT_SETTINGS,
      ...stored,
      thresholds: { ...DEFAULT_SETTINGS.thresholds, ...(stored.thresholds || {}) },
    };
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
