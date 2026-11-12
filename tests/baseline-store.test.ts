import test from 'node:test';
import assert from 'node:assert/strict';
import { selectBaseline, rescaleEyeDistance } from '../src/modules/posture/services/baseline-store.ts';
import type { SavedBaseline } from '../src/modules/settings/settings-schema.ts';

const front: SavedBaseline = {
  view: 'front',
  shoulderWidth: 0.33,
  neckVerticalRatio: 0.58,
  tiltOffsetDeg: 1,
  cameraDeviceId: 'A',
  calibratedAt: '2026-10-26T08:00:00.000Z',
};

test('selectBaseline: same camera keeps the baseline', () => {
  const b = selectBaseline({ front, side: null }, 'front', 'A');
  assert.equal(b.calibrated, true);
  assert.equal(b.shoulderWidth, 0.33);
});

test('selectBaseline: another camera drops it', () => {
  assert.equal(selectBaseline({ front, side: null }, 'front', 'B').calibrated, false);
});

test('selectBaseline: unknown active camera keeps it', () => {
  assert.equal(selectBaseline({ front, side: null }, 'front', undefined).calibrated, true);
});

test('selectBaseline: a baseline without a camera id fits any camera', () => {
  const { cameraDeviceId: _omit, ...noCamera } = front;
  assert.equal(selectBaseline({ front: noCamera, side: null }, 'front', 'Z').calibrated, true);
});

test('selectBaseline: side view with only a front baseline is uncalibrated', () => {
  const b = selectBaseline({ front, side: null }, 'side', 'A');
  assert.equal(b.calibrated, false);
  assert.equal(b.view, 'side');
});

test('rescaleEyeDistance: moves the stored cm with the focal ratio', () => {
  const b = { ...front, eyeDistanceCm: 40 };
  const r = rescaleEyeDistance(b, 0.866, 0.65);
  assert.ok(Math.abs((r.eyeDistanceCm ?? 0) - (40 * 0.65) / 0.866) < 1e-9);
  assert.equal(r.shoulderWidth, b.shoulderWidth);
  assert.equal(rescaleEyeDistance(b, 0.5, 0.5).eyeDistanceCm, 40);
});

test('rescaleEyeDistance: unchanged without a stored distance or with a bad ratio', () => {
  assert.equal(rescaleEyeDistance(front, 0.8, 0.6), front);
  assert.equal(rescaleEyeDistance({ ...front, eyeDistanceCm: 40 }, 0, 0.6).eyeDistanceCm, 40);
});
