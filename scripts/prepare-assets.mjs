// Copies the MediaPipe WASM runtime that matches the installed @mediapipe/tasks-vision
// into public/ and makes sure the pose model is present, so the app runs fully offline.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = path.join(root, 'public', 'mediapipe', 'wasm');
const modelPath = path.join(root, 'public', 'models', 'pose_landmarker_lite.task');
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

async function copyWasm() {
  await fs.rm(wasmDest, { recursive: true, force: true });
  await fs.mkdir(wasmDest, { recursive: true });
  for (const file of await fs.readdir(wasmSrc)) {
    await fs.copyFile(path.join(wasmSrc, file), path.join(wasmDest, file));
  }
  const pkg = JSON.parse(await fs.readFile(path.join(wasmSrc, '..', 'package.json'), 'utf-8'));
  console.log(`[prepare-assets] MediaPipe WASM ${pkg.version} -> public/mediapipe/wasm`);
}

async function ensureModel() {
  try {
    await fs.access(modelPath);
    return;
  } catch {
    // Model is committed to the repo; this only runs if it was deleted
  }
  console.log('[prepare-assets] Downloading pose model...');
  const res = await fetch(modelUrl);
  if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
  await fs.mkdir(path.dirname(modelPath), { recursive: true });
  await fs.writeFile(modelPath, Buffer.from(await res.arrayBuffer()));
}

try {
  await copyWasm();
  await ensureModel();
} catch (err) {
  console.error('[prepare-assets]', err.message);
  process.exit(1);
}
