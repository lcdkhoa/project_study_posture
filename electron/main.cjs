// Desktop shell: runs the bundled Next.js server on 127.0.0.1 and opens it in a window.
// Loopback is a secure context, so the camera works without HTTPS, and nothing is
// reachable from the network.
const { app, BrowserWindow, session, shell, dialog, utilityProcess } = require('electron');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');

let serverProcess = null;
let mainWindow = null;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() > deadline) reject(new Error(`Server did not start: ${url}`));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

async function startServer() {
  const serverDir = app.isPackaged
    ? path.join(process.resourcesPath, 'server')
    : path.join(__dirname, '..', '.next', 'standalone');
  const port = await getFreePort();
  const dataDir = path.join(app.getPath('userData'), 'data');

  serverProcess = utilityProcess.fork(path.join(serverDir, 'server.js'), [], {
    cwd: serverDir,
    serviceName: 'posture-server',
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '127.0.0.1',
      POSTURE_DATA_DIR: dataDir,
    },
  });
  serverProcess.on('exit', (code) => {
    serverProcess = null;
    if (code !== 0 && !app.isQuitting) {
      dialog.showErrorBox('AI Posture Guard', `Máy chủ nội bộ đã dừng (mã ${code}). Hãy mở lại ứng dụng.`);
      app.quit();
    }
  });

  const origin = `http://127.0.0.1:${port}`;
  await waitForServer(`${origin}/api/settings`, 30000);
  return origin;
}

function allowCameraOnly(origin) {
  const isOurs = (url) => {
    try {
      return new URL(url).origin === origin;
    } catch {
      return false;
    }
  };
  const allowed = new Set(['media', 'fullscreen', 'speaker-selection']);

  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    callback(allowed.has(permission) && isOurs(details.requestingUrl || wc.getURL()));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, requestingOrigin) => {
    return allowed.has(permission) && requestingOrigin === origin;
  });
  return isOurs;
}

async function createWindow() {
  const origin = await startServer();
  const isOurs = allowCameraOnly(origin);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: 'AI Posture Guard',
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // Links to other sites open in the normal browser, never inside the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isOurs(url)) shell.openExternal(url);
    return { action: isOurs(url) ? 'allow' : 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isOurs(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  await mainWindow.loadURL(origin);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() =>
    createWindow().catch((err) => {
      dialog.showErrorBox('AI Posture Guard', `Không khởi động được: ${err.message}`);
      app.quit();
    })
  );

  app.on('before-quit', () => {
    app.isQuitting = true;
    serverProcess?.kill();
  });
  app.on('window-all-closed', () => app.quit());
}
