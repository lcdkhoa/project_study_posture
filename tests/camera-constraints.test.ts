import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVideoConstraints } from '../src/modules/vision/services/camera-constraints.ts';

test('facing request asks for 720p and the preferred facing mode', () => {
  const c = buildVideoConstraints({ facing: 'environment' });
  assert.equal((c.width as ConstrainULongRange).ideal, 1280);
  assert.equal((c.height as ConstrainULongRange).ideal, 720);
  assert.equal((c.facingMode as ConstrainDOMStringParameters).ideal, 'environment');
});

test('an explicit device wins over facing mode', () => {
  const c = buildVideoConstraints({ facing: 'user', deviceId: 'cam-1' });
  assert.equal((c.deviceId as ConstrainDOMStringParameters).exact, 'cam-1');
  assert.equal(c.facingMode, undefined);
});
