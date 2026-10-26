// Copies the MediaPipe WASM runtime that matches the installed @mediapipe/tasks-vision
// into public/ and makes sure the pose and face models are present, so the app runs fully offline.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = path.join(root, 'public', 'mediapipe', 'wasm');
const MODELS = [
  {
    file: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
  {
    // Iris landmarks for the eye-to-screen distance
    file: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },
];

async function copyWasm() {
  await fs.rm(wasmDest, { recursive: true, force: true });
  await fs.mkdir(wasmDest, { recursive: true });
  for (const file of await fs.readdir(wasmSrc)) {
    await fs.copyFile(path.join(wasmSrc, file), path.join(wasmDest, file));
  }
  const pkg = JSON.parse(await fs.readFile(path.join(wasmSrc, '..', 'package.json'), 'utf-8'));
  console.log(`[prepare-assets] MediaPipe WASM ${pkg.version} -> public/mediapipe/wasm`);
}

async function ensureModel({ file, url }) {
  const modelPath = path.join(root, 'public', 'models', file);
  try {
    await fs.access(modelPath);
    return;
  } catch {
    // Models are committed to the repo; this only runs if one was deleted
  }
  console.log(`[prepare-assets] Downloading ${file}...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model download failed: HTTP ${res.status}`);
  await fs.mkdir(path.dirname(modelPath), { recursive: true });
  await fs.writeFile(modelPath, Buffer.from(await res.arrayBuffer()));
}

try {
  await copyWasm();
  for (const model of MODELS) await ensureModel(model);
} catch (err) {
  console.error('[prepare-assets]', err.message);
  process.exit(1);
}
