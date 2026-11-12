import test from 'node:test';
import assert from 'node:assert/strict';
import { rollFromGravity } from '../src/modules/device/device-roll.ts';

const G = 9.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

function near(actual: number | undefined, expected: number, tolerance = 0.01) {
  assert.ok(actual !== undefined, 'expected a roll angle');
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, got ${actual}`);
}

test('upright, upside down and landscape all count as level', () => {
  near(rollFromGravity(0, G), 0);
  near(rollFromGravity(0, -G), 0);
  near(rollFromGravity(G, 0), 0);
});

test('roll is the tilt from the nearest device axis', () => {
  near(Math.abs(rollFromGravity(G * Math.sin(rad(5)), G * Math.cos(rad(5)))!), 5);
  near(Math.abs(rollFromGravity(G * Math.sin(rad(50)), G * Math.cos(rad(50)))!), 40);
});

test('a phone lying almost flat has no usable roll', () => {
  assert.equal(rollFromGravity(0.1, 0.1), undefined);
});
