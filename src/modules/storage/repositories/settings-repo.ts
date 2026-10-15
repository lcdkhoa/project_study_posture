import { JsonFileAdapter } from '../adapters/json-file-adapter.ts';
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
};

export class SettingsRepository {
  private filePath: string;

  constructor(filePath: string = 'data/settings.json') {
    this.filePath = filePath;
  }

  async getSettings(): Promise<SystemSettings> {
    return await JsonFileAdapter.readJson<SystemSettings>(this.filePath, DEFAULT_SETTINGS);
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
