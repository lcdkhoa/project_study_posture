import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import manifest from '../src/app/manifest.ts';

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

test('vercel.json parses and has a rule for /sw.js', () => {
  const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(cfg.headers.some((h: { source: string }) => h.source === '/sw.js'));
});
