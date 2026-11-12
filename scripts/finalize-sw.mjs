// Runs after `next build` (npm "postbuild"): fills the placeholders in out/sw.js so that
//  - the app cache name is a hash of every precached file (any change to app code, audio,
//    manifest or icons gives a new cache name, and the old cache is deleted on activate);
//  - the model cache name is a hash of the AI models and MediaPipe WASM (re-downloaded only
//    when they really change, so a normal deploy does not throw away ~20 MB);
//  - the install step precaches the shell, the manifest, icons, every /_next/static file and
//    every voice clip, so the app works offline after the first online open.
// Models and WASM are NOT precached (large; 3 WASM variants, the browser uses 1): they stay
// cache-first on first use, which is why the README asks users to turn the camera on once online.
// Node built-ins only.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP_PLACEHOLDER = "'posture-guard-__BUILD__'";
const MODEL_PLACEHOLDER = "'posture-guard-models-__MODELS__'";
const PRECACHE_PLACEHOLDER = /\/\* __PRECACHE__ \*\/ \[[^\]]*\]/;

/** Every file under dir (recursive), as URL paths relative to outDir, sorted. */
function listFiles(outDir, relDir) {
  const abs = path.join(outDir, relDir);
  if (!existsSync(abs)) return [];
  const result = [];
  for (const name of readdirSync(abs)) {
    const rel = path.posix.join(relDir, name);
    if (statSync(path.join(outDir, rel)).isDirectory()) result.push(...listFiles(outDir, rel));
    else result.push(rel);
  }
  return result.sort();
}

/** Short content hash over (path, bytes) pairs so renames and edits both change it. */
function hashFiles(outDir, relPaths) {
  const hash = createHash('sha256');
  for (const rel of [...relPaths].sort()) {
    hash.update(rel);
    hash.update('\0');
    hash.update(readFileSync(path.join(outDir, rel)));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}

/**
 * Rewrites <outDir>/sw.js in place. Throws when a placeholder is missing so a broken
 * service worker is never deployed silently.
 */
export function finalizeServiceWorker(outDir) {
  const swPath = path.join(outDir, 'sw.js');
  let sw = readFileSync(swPath, 'utf8');
  if (!sw.includes(APP_PLACEHOLDER) || !sw.includes(MODEL_PLACEHOLDER) || !PRECACHE_PLACEHOLDER.test(sw)) {
    throw new Error('sw.js placeholders not found (already finalized?)');
  }
  if (!existsSync(path.join(outDir, 'index.html'))) throw new Error('out/index.html missing');

  const optional = [
    ...(existsSync(path.join(outDir, 'manifest.webmanifest')) ? ['manifest.webmanifest'] : []),
    ...listFiles(outDir, 'icons'),
    ...listFiles(outDir, '_next/static'),
    ...listFiles(outDir, 'audio').filter((f) => f.endsWith('.mp3')),
  ];
  const precache = optional.map((f) => `/${f}`);
  const version = hashFiles(outDir, ['index.html', ...optional]);
  const modelVersion = hashFiles(outDir, [...listFiles(outDir, 'models'), ...listFiles(outDir, 'mediapipe')]);

  sw = sw
    .replace(APP_PLACEHOLDER, `'posture-guard-${version}'`)
    .replace(MODEL_PLACEHOLDER, `'posture-guard-models-${modelVersion}'`)
    .replace(PRECACHE_PLACEHOLDER, JSON.stringify(precache, null, 2));
  writeFileSync(swPath, sw);
  return { version, modelVersion, precache };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { version, modelVersion, precache } = finalizeServiceWorker(path.join(root, 'out'));
    console.log(
      `[finalize-sw] cache posture-guard-${version}, models posture-guard-models-${modelVersion}, ${precache.length} precached URLs`,
    );
  } catch (err) {
    console.error('[finalize-sw]', err.message);
    process.exit(1);
  }
}
