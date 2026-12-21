import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../src/app/manifest.ts';
import { finalizeServiceWorker } from '../scripts/finalize-sw.mjs';

const m = manifest();

test('manifest is an installable standalone app', () => {
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, '/');
  const icons = m.icons ?? [];
  assert.ok(icons.some((i) => i.sizes === '192x192'));
  assert.ok(icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(icons.some((i) => i.purpose === 'maskable'));
});

test('every manifest icon exists in public/', () => {
  for (const icon of m.icons ?? []) {
    assert.ok(existsSync(new URL(`../public${icon.src}`, import.meta.url)), icon.src);
  }
});

test('service worker caches models and WASM, same-origin GET only', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes('/models/'));
  assert.ok(sw.includes('/mediapipe/'));
  assert.ok(sw.includes("'GET'"));
  assert.ok(sw.includes('location.origin'));
});

test('service worker skips Range, caches only 200 basic, refreshes the shell, installs best-effort', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("headers.has('range')"));
  assert.ok(sw.includes("response.status === 200 && response.type === 'basic'"));
  assert.ok(sw.includes('cache.put(SHELL, copy)'), 'navigation refreshes the cached shell');
  assert.ok(sw.includes('cache.add(precacheRequest(SHELL))') && sw.includes('.catch(() => {})'));
  assert.ok(!sw.includes('addAll'), 'atomic addAll would fail install on one 404');
  assert.ok(sw.includes('event.waitUntil('));
});

test('vercel.json parses, has a rule for /sw.js and runs the npm build hooks into out/', () => {
  const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(cfg.headers.some((h: { source: string }) => h.source === '/sw.js'));
  // Static export: the Next.js preset would look for .next/routes-manifest.json in out/ and fail
  assert.equal(cfg.framework, null);
  assert.equal(cfg.buildCommand, 'npm run build');
  assert.equal(cfg.outputDirectory, 'out');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.postbuild, 'node scripts/finalize-sw.mjs');
});

/** Minimal fake `out/` with the repo's real public/sw.js (placeholders intact). */
function makeFakeOut(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'pg-out-'));
  const put = (rel: string, content: string) => {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  };
  copyFileSync(fileURLToPath(new URL('../public/sw.js', import.meta.url)), path.join(dir, 'sw.js'));
  put('index.html', '<html>shell</html>');
  put('manifest.webmanifest', '{}');
  put('icons/icon-192.png', 'png');
  put('_next/static/chunks/app-abc.js', 'js');
  put('_next/static/css/app.css', 'css');
  put('audio/close.mp3', 'mp3-close');
  put('audio/en/close.mp3', 'mp3-close-en');
  put('audio/README.md', 'not a clip');
  put('models/pose_landmarker_lite.task', 'model');
  put('mediapipe/wasm/vision_wasm_internal.wasm', 'wasm');
  return dir;
}

const VERSION_RE = /const CACHE = 'posture-guard-([0-9a-f]{12})';/;
const MODEL_RE = /const MODEL_CACHE = 'posture-guard-models-([0-9a-f]{12})';/;

test('finalize-sw fills the cache versions and precache list', () => {
  const dir = makeFakeOut();
  try {
    const result = finalizeServiceWorker(dir);
    const sw = readFileSync(path.join(dir, 'sw.js'), 'utf8');
    assert.ok(!sw.includes('__BUILD__') && !sw.includes('__MODELS__') && !sw.includes('__PRECACHE__'));
    assert.equal(sw.match(VERSION_RE)?.[1], result.version);
    assert.equal(sw.match(MODEL_RE)?.[1], result.modelVersion);
    for (const url of [
      '/manifest.webmanifest',
      '/icons/icon-192.png',
      '/_next/static/chunks/app-abc.js',
      '/_next/static/css/app.css',
      '/audio/close.mp3',
      '/audio/en/close.mp3',
    ]) {
      assert.ok(sw.includes(`"${url}"`), url);
    }
    // Large assets stay cache-first on first use; non-clip files are skipped
    assert.ok(!sw.includes('"/models/') && !sw.includes('"/mediapipe/') && !sw.includes('README'));
    assert.throws(() => finalizeServiceWorker(dir), /placeholders/, 'running twice must fail loudly');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('finalize-sw: changing a clip changes the app cache, changing a model only the model cache', () => {
  const run = (edit?: (dir: string) => void) => {
    const dir = makeFakeOut();
    try {
      edit?.(dir);
      return finalizeServiceWorker(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const base = run();
  assert.deepEqual(run(), base, 'same content gives the same versions');
  const clip = run((d) => writeFileSync(path.join(d, 'audio/close.mp3'), 'mp3-close-v2'));
  assert.notEqual(clip.version, base.version);
  assert.equal(clip.modelVersion, base.modelVersion);
  const model = run((d) => writeFileSync(path.join(d, 'mediapipe/wasm/vision_wasm_internal.wasm'), 'wasm-v2'));
  assert.notEqual(model.modelVersion, base.modelVersion);
  assert.equal(model.version, base.version);
});
