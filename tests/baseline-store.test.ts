import test from 'node:test';
import assert from 'node:assert/strict';
import { selectBaseline } from '../src/modules/posture/services/baseline-store.ts';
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
