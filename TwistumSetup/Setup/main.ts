import { app, BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildInstallCommands,
  estimateInstallSize,
  getAdminMode,
  getPrivilegedCommand,
  runInstallCommands,
  type InstallPayload,
  type InstallStatusEvent,
} from './src/installer/engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

process.env.ELECTRON_DISABLE_GPU = '1';
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('disable-accelerated-2d-canvas');
app.disableHardwareAcceleration();

function sendInstallStatus(event: IpcMainEvent, status: InstallStatusEvent) {
  event.sender.send('install-status', status);
}

// ---------- First-boot state ----------

// The canonical location for setup state inside the installed OS. Overridable
// via env so it can be pointed at a temp dir during development/testing.
const SETUP_STATE_DIR = process.env.TWISTUM_SETUP_STATE_DIR ?? '/var/lib/twistum';
const SETUP_DATA_PATH = path.join(SETUP_STATE_DIR, 'setup-data.json');
const SETUP_MARKER_PATH = path.join(SETUP_STATE_DIR, 'setup-complete');

// Per-user mirror of the setup state. Writing to it needs no privileges, so a
// normal (non-root) install run never triggers a second password prompt just
// to record completion.
function getUserStateDir(): string {
  try {
    return path.join(app.getPath('appData'), 'twistum');
  } catch {
    return SETUP_STATE_DIR;
  }
}

function writeStateFiles(dir: string, content: string): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'setup-data.json'), content, 'utf8');
  fs.writeFileSync(path.join(dir, 'setup-complete'), 'completed\n', 'utf8');
}

function setupAlreadyDone(): boolean {
  try {
    if (fs.existsSync(SETUP_MARKER_PATH)) {
      return true;
    }
  } catch {
    // ignore
  }

  try {
    if (fs.existsSync(path.join(getUserStateDir(), 'setup-complete'))) {
      return true;
    }
  } catch {
    // ignore
  }

  return false;
}

function writeSetupState(payload?: InstallPayload): void {
  const profiles = Array.isArray(payload?.profiles) ? payload.profiles : [];
  const packages = Array.isArray(payload?.packages) ? payload.packages : [];
  const settings = payload?.settings ?? {};
  const content = JSON.stringify(
    {
      profiles,
      packages,
      settings,
      completedAt: new Date().toISOString(),
    },
    null,
    2,
  );

  // Root (e.g. launched via pkexec) and dev/test overrides write directly
  // without needing any elevation.
  const isRoot = process.getuid ? process.getuid() === 0 : false;
  if (isRoot || process.env.TWISTUM_SETUP_STATE_DIR) {
    try {
      writeStateFiles(SETUP_STATE_DIR, content);
      return;
    } catch (error) {
      console.log('Twistum Setup: failed to write setup state:', error);
    }
  }

  // Non-root: always record completion in the user's own config dir first, so
  // the wizard does not prompt again for the current user.
  try {
    writeStateFiles(getUserStateDir(), content);
  } catch (error) {
    console.log('Twistum Setup: failed to write user setup state:', error);
  }

  // Best-effort system-wide copy without prompting: `sudo -n` reuses the
  // credentials cached by the install commands just run, so no password is
  // asked again. pkexec has no non-interactive mode, so it is skipped rather
  // than showing a second prompt.
  if (getAdminMode() === 'sudo') {
    const priv = getPrivilegedCommand('bash', [
      '-lc',
      [
        'set -e',
        `mkdir -p "${SETUP_STATE_DIR}"`,
        `cat > "${SETUP_DATA_PATH}" <<'TWISTUM_SETUP_EOF'`,
        content,
        'TWISTUM_SETUP_EOF',
        `echo completed > "${SETUP_MARKER_PATH}"`,
      ].join('\n'),
    ]);

    if (priv) {
      const child = spawn(priv.command, ['-n', ...priv.args], { stdio: 'ignore' });
      child.on('error', (error: Error) => {
        console.log('Twistum Setup: failed to start system-wide setup state write:', error.message);
      });
    }
  }
}

// ---------- Window ----------

function createWindow(): void {
  const preloadPath = path.join(__dirname, 'preload.js');
  console.log('Electron preload path:', preloadPath, 'exists=', fs.existsSync(preloadPath));

  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const isDev = !app.isPackaged;
  const startUrl = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173';
  // main.js always sits next to the built index.html (dist/ in dev and in
  // electron-builder packages, dist/ under /usr/share/twistumsetup in the deb).
  const builtIndexPath = path.join(__dirname, 'index.html');

  if (isDev) {
    void mainWindow.loadURL(startUrl).catch(() => {
      // Dev server not running (e.g. `npx electron .` after `npm run build`):
      // fall back to the built renderer instead of showing a blank window.
      void mainWindow.loadFile(builtIndexPath);
    });
    return;
  }

  void mainWindow.loadFile(builtIndexPath);
}

app.whenReady().then(() => {
  if (!process.env.TWISTUM_SETUP_FORCE && setupAlreadyDone()) {
    console.log('Twistum Setup: initial setup already completed, exiting.');
    app.quit();
    return;
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// ---------- IPC ----------

ipcMain.on('install-packages', (event: IpcMainEvent, payload?: InstallPayload) => {
  console.log('install-packages payload:', JSON.stringify(payload, null, 2));

  const hasPackages = Array.isArray(payload?.packages) && payload.packages.length > 0;
  const hasSettings = !!payload?.settings && Object.keys(payload.settings).length > 0;

  if (!hasPackages && !hasSettings) {
    event.sender.send('install-log', 'Error: The package list and settings are empty or corrupted.\n');
    sendInstallStatus(event, { state: 'failed', message: 'The package list and settings are empty or corrupted.' });
    return;
  }

  const packageNames = (payload?.packages ?? [])
    .map((item) => item.package ?? item.name)
    .filter((name): name is string => typeof name === 'string' && name.trim().length > 0);

  if (hasPackages && packageNames.length === 0) {
    event.sender.send('install-log', 'Error: No valid package names found in the request.\n');
    sendInstallStatus(event, { state: 'failed', message: 'No valid package names found in the request.' });
    return;
  }

  const commands = buildInstallCommands(payload);

  if (!commands || commands.length === 0) {
    event.sender.send('install-log', 'Error: no installer commands could be built for the selected packages.\n');
    sendInstallStatus(event, { state: 'failed', message: 'No installer commands could be built for the selected packages.' });
    return;
  }

  // pass payload so runInstallCommands can compute total package count
  runInstallCommands(
    commands,
    {
      onLog: (text) => event.sender.send('install-log', text),
      onStatus: (status) => event.sender.send('install-status', status),
      onProgress: (progress) => event.sender.send('install-progress', progress),
      onComplete: (completedPayload) => writeSetupState(completedPayload),
    },
    payload,
  );
});

ipcMain.on('save-packages-json', (_event, data: unknown) => {
  const output = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const filePath = path.join(app.getPath('userData'), 'selected-packages.json');

  fs.writeFileSync(filePath, output, 'utf8');
});

ipcMain.on('save-setup-data', (_event, data: unknown) => {
  const output = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const filePath = path.join(app.getPath('userData'), 'setup-data.json');

  fs.writeFileSync(filePath, output, 'utf8');
});

ipcMain.handle('estimate-install-size', (_event, payload?: InstallPayload) => {
  return estimateInstallSize(payload);
});

ipcMain.on('quit-app', () => {
  app.quit();
});
