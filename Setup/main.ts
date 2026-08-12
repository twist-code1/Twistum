import { app, BrowserWindow, ipcMain, type IpcMainEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

process.env.ELECTRON_DISABLE_GPU = '1';
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('disable-accelerated-2d-canvas');
app.disableHardwareAcceleration();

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

function checkPkexecUsable(): boolean {
  try {
    const res = spawnSync('pkexec', ['--version'], { stdio: 'ignore' });
    return res.status === 0 || res.status === null;
  } catch (e) {
    return false;
  }
}

function findExecutable(name: string): string | null {
  const result = spawnSync('bash', ['-lc', `command -v ${name} 2>/dev/null`], {
    encoding: 'utf8',
  });
  const pathResult = (result.stdout ?? '').trim();
  return pathResult || null;
}

function getAptInstallCommand(packageNames: string[]) {
  const mode = getAdminMode();
  const aptPath = findExecutable('apt-get');

  if (!aptPath) {
    return null;
  }

  if (mode === 'root') {
    return { command: aptPath, args: ['install', '-y', ...packageNames] };
  }

  if (mode === 'pkexec') {
    return {
      command: findExecutable('pkexec') ?? 'pkexec',
      args: ['env', 'DEBIAN_FRONTEND=noninteractive', aptPath, 'install', '-y', ...packageNames],
    };
  }

  if (mode === 'sudo') {
    return {
      command: findExecutable('sudo') ?? 'sudo',
      args: [aptPath, 'install', '-y', ...packageNames],
    };
  }

  return null;
}

type InstallCommand = {
  description: string;
  command: string;
  args: string[];
  packageCount?: number;
};

function getFlatpakInstallCommand(packageNames: string[]): InstallCommand | null {
  if (packageNames.length === 0) {
    return null;
  }

  const flatpakPath = spawnSync('bash', ['-lc', 'command -v flatpak'], { encoding: 'utf8' }).stdout?.trim();
  if (!flatpakPath) {
    return null;
  }

  return {
    description: 'flatpak install',
    command: 'flatpak',
    args: ['install', '-y', 'flathub', ...packageNames],
    packageCount: packageNames.length,
  };
}

function buildInstallCommands(payload?: InstallPayload): InstallCommand[] | null {
  if (!payload || !Array.isArray(payload.packages) || payload.packages.length === 0) {
    return null;
  }

  const aptPackages: string[] = [];
  const flatpakPackages: string[] = [];
  const unsupportedPackages: string[] = [];

  for (const item of payload.packages) {
    const packageName = item.package ?? item.name ?? '';
    const source = String(item.source ?? 'apt').toLowerCase();
    if (!packageName) {
      continue;
    }

    if (source === 'apt' || source === 'repository') {
      aptPackages.push(packageName);
      continue;
    }

    if (source === 'flatpak') {
      flatpakPackages.push(packageName);
      continue;
    }

    unsupportedPackages.push(packageName);
  }

  const commands: InstallCommand[] = [];

  if (aptPackages.length > 0) {
    const aptCommand = getAptInstallCommand(aptPackages);
    if (!aptCommand) {
      return null;
    }

    commands.push({
      description: 'apt-get install',
      command: aptCommand.command,
      args: aptCommand.args,
      packageCount: aptPackages.length,
    });
  }

  if (flatpakPackages.length > 0) {
    const flatpakCommand = getFlatpakInstallCommand(flatpakPackages);
    if (!flatpakCommand) {
      return null;
    }

    commands.push(flatpakCommand);
  }

  if (unsupportedPackages.length > 0) {
    commands.push({
      description: 'unsupported packages',
      command: 'bash',
      args: ['-lc', `echo "Unsupported package sources for: ${unsupportedPackages.join(', ')}" >&2; exit 1`],
      packageCount: unsupportedPackages.length,
    });
  }

  return commands;
}

function runInstallCommands(commands: InstallCommand[], event: IpcMainEvent, payload?: InstallPayload) {
  if (commands.length === 0) {
    event.sender.send('install-log', 'No installation commands are available for the selected packages.\n');
    return;
  }

  const totalPackages = payload && Array.isArray(payload.packages) ? payload.packages.length : commands.reduce((s, c) => s + (c.packageCount ?? 1), 0);
  let completedPackages = 0;

  // Log detected authorization mode to the renderer
  const mode = getAdminMode();
  event.sender.send('install-log', `Authorization mode: ${mode ?? 'none'}\n`);
  if (mode === 'sudo') {
    event.sender.send('install-log', 'Note: sudo may prompt for a password which cannot be entered from this GUI. Consider running the app with elevated privileges or ensuring passwordless sudo.\n');
  }
  if (mode === 'pkexec' && !checkPkexecUsable()) {
    event.sender.send('install-log', 'Warning: pkexec detected but appears unusable in this environment. The installer may fail to prompt for authorization.\n');
  }

  const runNext = (index: number) => {
    if (index >= commands.length) {
      event.sender.send('install-log', '\nInstallation completed successfully.\n');
      // final progress
      event.sender.send('install-progress', { index: commands.length, total: commands.length, percent: 100, description: 'Completed' });
      return;
    }

    const commandSpec = commands[index];
    event.sender.send('install-log', `Running ${commandSpec.description}: ${commandSpec.command} ${commandSpec.args.join(' ')}\n`);
    // notify renderer about command start (compute percent by packages completed)
    event.sender.send('install-progress', {
      index,
      total: commands.length,
      percent: Math.round((completedPackages / Math.max(totalPackages, 1)) * 100),
      description: commandSpec.description,
    });

    const child = spawn(commandSpec.command, commandSpec.args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    // Micro-progress within a command: compute start/end percents
    const startPercent = Math.round((completedPackages / Math.max(totalPackages, 1)) * 100);
    const endPercent = Math.round(((completedPackages + (commandSpec.packageCount ?? 1)) / Math.max(totalPackages, 1)) * 100);
    let lastPercent = startPercent;
    let chunkCount = 0;

    child.stdout.on('data', (data: Buffer | string) => {
      const text = data.toString();
      event.sender.send('install-log', text);
      // every chunk advances the progress a bit, capped to endPercent
      chunkCount += 1;
      const steps = 8; // number of micro steps between start and end
      const step = Math.max(1, Math.floor((endPercent - startPercent) / steps));
      const next = Math.min(endPercent, lastPercent + step);
      if (next !== lastPercent) {
        lastPercent = next;
        event.sender.send('install-progress', {
          index,
          total: commands.length,
          percent: next,
          description: commandSpec.description,
        });
      }
    });

    child.stderr.on('data', (data: Buffer | string) => {
      const text = data.toString();
      event.sender.send('install-log', `Error: ${text}`);
    });

    child.on('close', (code) => {
      if (code === 0) {
        // increment completedPackages by the number of packages this command handled
        completedPackages += commandSpec.packageCount ?? 1;
        const percent = Math.min(100, Math.round((completedPackages / Math.max(totalPackages, 1)) * 100));
        event.sender.send('install-progress', {
          index: index + 1,
          total: commands.length,
          percent,
          description: commandSpec.description,
        });

        runNext(index + 1);
        return;
      }

      event.sender.send('install-log', `\nCommand exited with code ${code}.\n`);
    });

    child.on('error', (error: Error) => {
      event.sender.send('install-log', `Failed to start the command: ${error.message}\n`);
    });
  };

  runNext(0);
}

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
  console.log('install-packages payload:', JSON.stringify(payload, null, 2));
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

  const commands = buildInstallCommands(payload);

  if (!commands) {
    event.sender.send('install-log', 'Error: no installer commands could be built for the selected packages.\n');
    return;
  }

  // pass payload so runInstallCommands can compute total package count
  runInstallCommands(commands, event, payload);
});

ipcMain.on('save-packages-json', (_event, data: unknown) => {
  const output = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  const filePath = path.join(app.getPath('userData'), 'selected-packages.json');

  fs.writeFileSync(filePath, output, 'utf8');
});

ipcMain.handle('estimate-install-size', (_event, payload?: InstallPayload) => {
  return estimateInstallSize(payload);
});