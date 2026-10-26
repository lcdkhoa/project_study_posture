// next build's standalone output omits static assets; copy them in so
// .next/standalone can run on its own (start-local, Electron desktop app).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const standalone = path.join(root, '.next', 'standalone');

async function copyDir(from, to) {
  await fs.rm(to, { recursive: true, force: true });
  await fs.cp(from, to, { recursive: true });
}

await fs.access(path.join(standalone, 'server.js'));
await copyDir(path.join(root, '.next', 'static'), path.join(standalone, '.next', 'static'));
await copyDir(path.join(root, 'public'), path.join(standalone, 'public'));
// The repo's own data/ must never ship inside the app
await fs.rm(path.join(standalone, 'data'), { recursive: true, force: true });
console.log('[prepare-standalone] static + public copied into .next/standalone');
