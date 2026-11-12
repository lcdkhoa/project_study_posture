import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elapsedForFrame } from '../src/lib/frame-time.ts';

test('elapsedForFrame returns seconds between frames', () => {
  assert.ok(Math.abs(elapsedForFrame(1000, 1033) - 0.033) < 1e-9);
});

test('elapsedForFrame ignores a long hidden-tab gap', () => {
  assert.equal(elapsedForFrame(1000, 61000), 0.5);
});

test('elapsedForFrame never goes negative', () => {
  assert.equal(elapsedForFrame(1000, 900), 0);
});
