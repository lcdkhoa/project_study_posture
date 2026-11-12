import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateGate, DETECTION_INTERVAL_MS, UI_INTERVAL_MS } from '../src/lib/rate-gate.ts';

test('gate opens on the first call, then once per interval', () => {
  const gate = createRateGate(100);
  assert.deepEqual([0, 50, 100, 150, 260].map(gate), [true, false, true, false, true]);
});

test('each gate keeps its own clock', () => {
  const a = createRateGate(100);
  const b = createRateGate(100);
  assert.equal(a(0), true);
  assert.equal(b(10), true);
  assert.equal(a(50), false);
});

test('interval constants', () => {
  assert.equal(DETECTION_INTERVAL_MS, 66);
  assert.equal(UI_INTERVAL_MS, 200);
});
