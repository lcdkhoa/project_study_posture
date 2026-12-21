import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('MediaPipe CDN fallback version matches the installed package', async () => {
  const pkg = JSON.parse(await fs.readFile('package.json', 'utf-8'));
  const installed = JSON.parse(await fs.readFile('node_modules/@mediapipe/tasks-vision/package.json', 'utf-8'));
  const hook = await fs.readFile('src/modules/vision/hooks/use-pose-landmarker.ts', 'utf-8');
  const constant = hook.match(/MEDIAPIPE_VERSION = '([^']+)'/)?.[1];

  assert.equal(constant, pkg.dependencies['@mediapipe/tasks-vision']);
  assert.equal(constant, installed.version);
});

test('Offline assets are bundled and the UI loads nothing from external hosts', async () => {
  await fs.access('public/models/pose_landmarker_lite.task');
  await fs.access('public/models/face_landmarker.task');
  await fs.access('public/mediapipe/wasm/vision_wasm_internal.wasm');

  const layout = await fs.readFile('src/app/layout.tsx', 'utf-8');
  assert.ok(!layout.includes('fonts.googleapis.com'));
});

test('every Vietnamese voice line the app can say has a recorded MP3', async () => {
  const { ALERT_CLIP_KEYS, alertClipUrl } = await import('../src/modules/posture/services/alert-phrases.ts');
  const missing: string[] = [];
  for (const key of ALERT_CLIP_KEYS) {
    try {
      await fs.access(`public${alertClipUrl(key, 'vi')}`);
    } catch {
      missing.push(`${key}.mp3`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every English voice line has a recorded MP3 once generated', { todo: 'Add 16 MP3 files under public/audio/en/' }, async () => {
  const { ALERT_CLIP_KEYS, alertClipUrl } = await import('../src/modules/posture/services/alert-phrases.ts');
  const missing: string[] = [];
  for (const key of ALERT_CLIP_KEYS) {
    try {
      await fs.access(`public${alertClipUrl(key, 'en')}`);
    } catch {
      missing.push(`en/${key}.mp3`);
    }
  }
  assert.deepEqual(missing, []);
});
