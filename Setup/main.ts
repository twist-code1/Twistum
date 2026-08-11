import { app, BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PackageItem = {
  package?: string;
  name?: string;
  source?: string;
};

type InstallPayload = {
  packages?: PackageItem[];
};

function estimateAptPackageSizeMb(packageName: string): number | null {
  const result = spawnSync(
    'bash',
    [
      '-lc',
      `apt-cache show "${packageName.replace(/"/g, '\\"')}" 2>/dev/null | awk '/^(Installed-Size|Size):/ {print $2; exit}'`,
    ],
    { encoding: 'utf8' },
  );

  const raw = Number.parseInt((result.stdout ?? '').trim(), 10);

  if (Number.isFinite(raw) && raw > 0) {
    return raw / 1024;
  }

  return null;
}

function estimateInstallSize(payload?: InstallPayload): number {
  if (!payload || !Array.isArray(payload.packages) || payload.packages.length === 0) {
    return 0;
  }

  const fallbackWeights: Record<string, number> = {
    apt: 35,
    repository: 180,
    flatpak: 480,
    appimage: 260,
  };

  let totalMb = 0;

  for (const item of payload.packages) {
    const packageName = item.package ?? item.name ?? '';
    const source = String((item as { source?: string }).source ?? 'apt').toLowerCase();

    if (source === 'apt' && packageName) {
      const realSize = estimateAptPackageSizeMb(packageName);
      totalMb += realSize ?? fallbackWeights.apt;
      continue;
    }

    totalMb += fallbackWeights[source] ?? 160;
  }

  return Number(totalMb.toFixed(1));
}

function getAdminMode(): 'root' | 'pkexec' | 'sudo' | null {
  if (process.getuid && process.getuid() === 0) {
    return 'root';
  }

  const pkexecCheck = spawnSync('bash', ['-lc', 'command -v pkexec >/dev/null 2>&1'], { stdio: 'ignore' });
  if (pkexecCheck.status === 0) {
    return 'pkexec';
  }

  const sudoCheck = spawnSync('bash', ['-lc', 'command -v sudo >/dev/null 2>&1'], { stdio: 'ignore' });
  if (sudoCheck.status === 0) {
    return 'sudo';
  }

  return null;
}

function getAptInstallCommand(packageNames: string[]) {
  const mode = getAdminMode();

  if (mode === 'root') {
    return { command: 'apt-get', args: ['install', '-y', ...packageNames] };
  }

  if (mode === 'pkexec') {
    return {
      command: 'pkexec',
      args: ['env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y', ...packageNames],
    };
  }

  if (mode === 'sudo') {
    return {
      command: 'sudo',
      args: ['-n', 'apt-get', 'install', '-y', ...packageNames],
    };
  }

  return null;
}

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const isDev = !app.isPackaged;
  const startUrl = 'http://localhost:5173';
  const builtIndexPath = path.join(__dirname, 'dist', 'index.html');

  if (isDev) {
    void mainWindow.loadURL(startUrl);
    return;
  }

  void mainWindow.loadFile(builtIndexPath);
}

app.whenReady().then(() => {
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

ipcMain.on('install-packages', (event: IpcMainEvent, payload?: InstallPayload) => {
  if (!payload || !Array.isArray(payload.packages) || payload.packages.length === 0) {
    event.sender.send('install-log', 'Error: The package list is empty or corrupted.\n');
    return;
  }

  const packageNames = payload.packages
    .map((item) => item.package ?? item.name)
    .filter((name): name is string => typeof name === 'string' && name.trim().length > 0);

  if (packageNames.length === 0) {
    event.sender.send('install-log', 'Error: No valid package names found in the request.\n');
    return;
  }

  const adminCommand = getAptInstallCommand(packageNames);

  if (!adminCommand) {
    event.sender.send('install-log', 'Error: no administrator rights available. Run the installer as root or allow sudo/pkexec for Debian package installation.\n');
    return;
  }

  const { command, args } = adminCommand;
  event.sender.send('install-log', `Authorization mode: ${command === 'apt-get' ? 'root session' : command}.\n`);

  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (data: Buffer | string) => {
    event.sender.send('install-log', data.toString());
  });

  child.stderr.on('data', (data: Buffer | string) => {
    event.sender.send('install-log', `Error: ${data.toString()}`);
  });

  child.on('close', (code) => {
    if (code === 0) {
      event.sender.send('install-log', '\nInstallation completed successfully.\n');
      return;
    }

    event.sender.send('install-log', `\nInstallation finished with exit code ${code}.\n`);
  });

  child.on('error', (error: Error) => {
    event.sender.send('install-log', `Failed to start the installation process: ${error.message}\n`);
  });
});

ipcMain.on('save-packages-json', (_event, data: unknown) => {
  const output = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const filePath = path.join(app.getPath('userData'), 'selected-packages.json');

  fs.writeFileSync(filePath, output, 'utf8');
});

ipcMain.handle('estimate-install-size', (_event, payload?: InstallPayload) => {
  return estimateInstallSize(payload);
});