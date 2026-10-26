// Runs the production build on this machine at http://localhost:3000.
// Data stays in ./data next to the project (the standalone server changes cwd).
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = path.join(root, '.next', 'standalone', 'server.js');

if (!fs.existsSync(server)) {
  console.error('Chưa có bản build. Hãy chạy: npm run build');
  process.exit(1);
}

process.env.POSTURE_DATA_DIR ||= path.join(root, 'data');
process.env.PORT ||= '3000';
// localhost only: the camera is allowed without HTTPS and nothing is exposed to the network
process.env.HOSTNAME ||= '127.0.0.1';

console.log(`AI Posture Guard: http://localhost:${process.env.PORT}  (dữ liệu: ${process.env.POSTURE_DATA_DIR})`);
await import(pathToFileURL(server).href);

// start.bat sets OPEN_BROWSER=1: open the page once the server answers
if (process.env.OPEN_BROWSER) {
  const url = `http://localhost:${process.env.PORT}`;
  const tryOpen = (attempt = 0) => {
    http
      .get(`${url}/api/settings`, (res) => {
        res.resume();
        const [cmd, args] =
          process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
          : process.platform === 'darwin' ? ['open', [url]]
          : ['xdg-open', [url]];
        spawn(cmd, args, { stdio: 'ignore', detached: true }).unref();
      })
      .on('error', () => attempt < 60 && setTimeout(() => tryOpen(attempt + 1), 500));
  };
  tryOpen();
}
