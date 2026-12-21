import test from 'node:test';
import assert from 'node:assert/strict';
import { listCameraOptions } from '../src/modules/vision/services/camera-labels.ts';

const dev = (labels: string[]) => labels.map((label, i) => ({ deviceId: `id${i}`, label }));

test('iOS labels get friendly names, virtual cameras are dropped', () => {
  const options = listCameraOptions(
    dev(['Front Camera', 'Back Camera', 'Back Ultra Wide Camera', 'Back Telephoto Camera', 'Back Dual Wide Camera', 'Back Triple Camera'])
  );
  assert.deepEqual(
    options.map((o) => o.name),
    ['Camera trước', 'Camera sau – chính', 'Camera sau – góc rộng', 'Camera sau – tele']
  );
  assert.deepEqual(options.map((o) => o.deviceId), ['id0', 'id1', 'id2', 'id3']);
  assert.ok(options[2].note);
  assert.equal(options[2].kind, 'back-wide');
  assert.equal(options[0].facing, 'user');
  assert.equal(options[1].facing, 'environment');
});

test('Vietnamese labels are recognised too', () => {
  const options = listCameraOptions(dev(['Camera trước', 'Camera mặt sau', 'Camera siêu rộng mặt sau']));
  assert.deepEqual(options.map((o) => o.kind), ['front', 'back-main', 'back-wide']);
});

test('Android labels are numbered per facing in order of appearance', () => {
  const options = listCameraOptions(dev(['camera2 1, facing front', 'camera2 0, facing back', 'camera2 2, facing back']));
  assert.deepEqual(options.map((o) => o.name), ['Camera trước', 'Camera sau 1', 'Camera sau 2']);
  assert.deepEqual(options.map((o) => o.facing), ['user', 'environment', 'environment']);
  assert.deepEqual(options.map((o) => o.kind), ['front', 'other', 'other']);
});

test('a second Android front camera is numbered', () => {
  const options = listCameraOptions(dev(['camera2 1, facing front', 'camera 3, facing front']));
  assert.deepEqual(options.map((o) => o.name), ['Camera trước', 'Camera trước 2']);
});

test('empty labels fall back to a number, other labels are kept', () => {
  assert.deepEqual(listCameraOptions(dev(['', ''])).map((o) => o.name), ['Camera 1', 'Camera 2']);
  const [webcam] = listCameraOptions(dev(['Integrated Camera (04f2:b6dd)']));
  assert.equal(webcam.name, 'Integrated Camera (04f2:b6dd)');
  assert.equal(webcam.kind, 'other');
});

test('English locale formats camera option names and ultra-wide note', () => {
  const options = listCameraOptions(
    dev(['Front Camera', 'Back Camera', 'Back Ultra Wide Camera', 'Back Telephoto Camera']),
    'en'
  );
  assert.deepEqual(
    options.map((o) => o.name),
    ['Front camera', 'Back camera – main', 'Back camera – ultra wide', 'Back camera – tele']
  );
  assert.match(options[2].note ?? '', /center/i);
});
