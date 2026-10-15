import type { PostureBaseline } from '../types/posture.types.ts';

export interface CalibrationSample {
  shoulderWidth: number;
  neckVerticalRatio: number;
}

export class CalibrationManager {
  private samples: CalibrationSample[] = [];

  addSample(sample: CalibrationSample): void {
    if (sample.shoulderWidth > 0 && sample.neckVerticalRatio > 0) {
      this.samples.push(sample);
    }
  }

  getSampleCount(): number {
    return this.samples.length;
  }

  reset(): void {
    this.samples = [];
  }

  calculateBaseline(): PostureBaseline {
    if (this.samples.length === 0) {
      return {
        calibrated: false,
        shoulderWidth: 0.35,
        neckVerticalRatio: 0.56,
      };
    }

    const totalWidth = this.samples.reduce((acc, s) => acc + s.shoulderWidth, 0);
    const totalNeck = this.samples.reduce((acc, s) => acc + s.neckVerticalRatio, 0);

    return {
      calibrated: true,
      shoulderWidth: totalWidth / this.samples.length,
      neckVerticalRatio: totalNeck / this.samples.length,
    };
  }
}
