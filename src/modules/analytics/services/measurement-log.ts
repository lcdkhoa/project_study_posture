import type { PostureTelemetry } from '../../posture/types/posture.types.ts';

/**
 * Raw measurements sampled at a fixed rate, for validation experiments: compare them with
 * angles measured by hand (protractor or Kinovea) and report the error.
 */
export interface MeasurementRow {
  seconds: number;
  telemetry: PostureTelemetry;
}

const COLUMNS: { header: string; get: (t: PostureTelemetry) => number | string | boolean | undefined }[] = [
  { header: 'Vị trí camera', get: (t) => t.view },
  { header: 'Cúi cổ (độ)', get: (t) => t.neckFlexionDeg },
  { header: 'Điểm cổ RULA', get: (t) => t.rulaNeckScore },
  { header: 'Gập thân (độ)', get: (t) => t.trunkFlexionDeg },
  { header: 'Lệch vai (độ)', get: (t) => t.shoulderTiltDeg },
  { header: 'Nghiêng đầu (độ)', get: (t) => t.headTiltDeg },
  { header: 'Độ cao đầu (%)', get: (t) => t.headHeightPct },
  { header: 'Khoảng cách mắt (cm)', get: (t) => t.eyeDistanceCm },
  { header: 'Nguồn khoảng cách', get: (t) => t.distanceSource },
  { header: 'Cỡ vai (%)', get: (t) => t.proximityPct },
  { header: 'Quá gần', get: (t) => t.isTooClose },
  { header: 'Lệch vai', get: (t) => t.isTilted },
  { header: 'Nghiêng đầu', get: (t) => t.isHeadTilted },
  { header: 'Cúi đầu', get: (t) => t.isHeadDropped },
  { header: 'Cúi cổ', get: (t) => t.isNeckFlexed },
  { header: 'Gập thân', get: (t) => t.isTrunkFlexed },
];

function formatCell(v: number | string | boolean | undefined): string {
  if (v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `"${v}"`;
}

export class MeasurementLog {
  private rows: MeasurementRow[] = [];
  private elapsed = 0;
  private sinceLast = Infinity;
  private readonly intervalSeconds: number;
  private readonly maxRows: number;

  constructor(intervalSeconds: number = 0.5, maxRows: number = 4 * 3600 * 2 /* 4 hours at 2 rows per second */) {
    this.intervalSeconds = intervalSeconds;
    this.maxRows = maxRows;
  }

  /** Advances the clock and records a row at most once per interval. */
  add(dt: number, telemetry: PostureTelemetry | undefined): void {
    this.elapsed += dt;
    this.sinceLast += dt;
    if (!telemetry || this.sinceLast < this.intervalSeconds || this.rows.length >= this.maxRows) return;
    this.sinceLast = 0;
    this.rows.push({ seconds: this.elapsed, telemetry });
  }

  get size(): number {
    return this.rows.length;
  }

  clear(): void {
    this.rows = [];
    this.elapsed = 0;
    this.sinceLast = Infinity;
  }

  /** CSV with UTF-8 BOM so Excel shows Vietnamese headers correctly. */
  toCsv(): string {
    const lines = [['"Thời điểm (giây)"', ...COLUMNS.map((c) => `"${c.header}"`)].join(',')];
    for (const row of this.rows) {
      lines.push([row.seconds.toFixed(1), ...COLUMNS.map((c) => formatCell(c.get(row.telemetry)))].join(','));
    }
    return '﻿' + lines.join('\r\n');
  }
}
