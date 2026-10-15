import test from 'node:test';
import assert from 'node:assert/strict';
import { ReportExporter } from '../src/modules/analytics/services/report-exporter.ts';
import type { SessionRecord } from '../src/modules/storage/types/storage.types.ts';

const sampleSession: SessionRecord = {
  id: 'test-session-1',
  mode: 'classroom',
  title: 'Tiết 3 - Lớp 10A1',
  startTime: '2026-10-15T08:00:00.000Z',
  endTime: '2026-10-15T08:45:00.000Z',
  totalSeconds: 2700,
  goodPostureSeconds: 2430,
  goodPosturePercentage: 90,
  totalAlerts: 4,
  violationsBreakdown: {
    closeCount: 1,
    tiltCount: 1,
    slouchCount: 2,
  },
  studentReports: [
    { studentId: 'HS #1', studentName: 'Nguyễn Văn A', violationSeconds: 120, alertCount: 2 },
    { studentId: 'HS #2', studentName: 'Trần Thị B', violationSeconds: 150, alertCount: 2 },
  ],
  logs: [
    { timestamp: '08:05:00', message: 'Bắt đầu tiết học', type: 'info' },
    { timestamp: '08:15:30', message: 'HS #1 cúi gục đầu', type: 'alert' },
  ],
};

test('ReportExporter.exportToCsv generates valid CSV with UTF-8 BOM and headers', () => {
  const csv = ReportExporter.exportToCsv(sampleSession);

  // Must start with UTF-8 BOM (\uFEFF) for Excel Vietnamese character compatibility
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('BÁO CÁO GIÁM SÁT TƯ THẾ HỌC ĐƯỜNG'));
  assert.ok(csv.includes('Tiết 3 - Lớp 10A1'));
  assert.ok(csv.includes('90%'));
  assert.ok(csv.includes('Nguyễn Văn A'));
  assert.ok(csv.includes('Trần Thị B'));
});

test('ReportExporter.exportToJson outputs formatted valid JSON', () => {
  const jsonStr = ReportExporter.exportToJson(sampleSession);
  const parsed = JSON.parse(jsonStr);

  assert.equal(parsed.id, sampleSession.id);
  assert.equal(parsed.title, sampleSession.title);
  assert.equal(parsed.goodPosturePercentage, 90);
});
