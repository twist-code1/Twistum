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
  profiles?: string[];
  settings?: Record<string, string>;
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

function getPrivilegedCommand(baseCommand: string, baseArgs: string[]): { command: string; args: string[] } | null {
  const mode = getAdminMode();

  if (mode === 'root') {
    return { command: baseCommand, args: baseArgs };
  }

  if (mode === 'pkexec') {
    return {
      command: findExecutable('pkexec') ?? 'pkexec',
      args: ['env', 'DEBIAN_FRONTEND=noninteractive', baseCommand, ...baseArgs],
    };
  }

  if (mode === 'sudo') {
    return {
      command: findExecutable('sudo') ?? 'sudo',
      args: [baseCommand, ...baseArgs],
    };
  }

  return null;
}

function getAptInstallCommand(packageNames: string[]) {
  const aptPath = findExecutable('apt-get');

  if (!aptPath) {
    return null;
  }

  return getPrivilegedCommand(aptPath, ['install', '-y', ...packageNames]);
}

type InstallCommand = {
  description: string;
  command: string;
  args: string[];
  packageCount?: number;
};

type InstallStatusEvent = {
  state: 'waiting' | 'running' | 'success' | 'failed';
  message?: string;
};

function sendInstallStatus(event: IpcMainEvent, status: InstallStatusEvent) {
  event.sender.send('install-status', status);
}

function getFlatpakInstallCommand(packageNames: string[]): InstallCommand | null {
  if (packageNames.length === 0) {
    return null;
  }

  const flatpakPath = spawnSync('bash', ['-lc', 'command -v flatpak'], { encoding: 'utf8' }).stdout?.trim();
  if (!flatpakPath) {
    // Do not abort the whole install: apt steps have already run by the time
    // this command is reached. Fail just this step with a clear message.
    return {
      description: 'flatpak install (flatpak not found)',
      command: 'bash',
      args: [
        '-lc',
        'echo "flatpak is not installed. Install the flatpak package first (e.g. apt install flatpak), then retry." >&2; exit 1',
      ],
      packageCount: packageNames.length,
    };
  }

  const script = [
    'set -e',
    'if [ "$(id -u)" = "0" ]; then',
    '  flatpak remote-add --if-not-exists --system flathub https://flathub.org/repo/flathub.flatpakrepo',
    `  flatpak install -y --system flathub ${packageNames.join(' ')}`,
    'else',
    '  flatpak remote-add --if-not-exists --user flathub https://flathub.org/repo/flathub.flatpakrepo',
    `  flatpak install -y --user flathub ${packageNames.join(' ')}`,
    'fi',
  ].join('\n');

  return {
    description: 'flatpak install',
    command: 'bash',
    args: ['-lc', script],
    packageCount: packageNames.length,
  };
}

// ---------- AppImage installs ----------

type AppImageSpec = {
  packageName: string;
  installDir: string;
  binaryName: string;
  archive?: boolean;
  desktop: {
    name: string;
    comment?: string;
    icon?: string;
    categories?: string;
  };
  source?: {
    kind: 'github-latest' | 'jetbrains';
    owner?: string;
    repo?: string;
    assetPattern?: string;
    code?: string;
  };
  fallbackUrl?: string;
};

const appimageSpecs: Record<string, AppImageSpec> = {
  obsidian: {
    packageName: 'obsidian',
    installDir: '/opt/obsidian',
    binaryName: 'Obsidian.AppImage',
    desktop: {
      name: 'Obsidian',
      comment: 'Notes and knowledge base',
      icon: 'obsidian',
      categories: 'Office;',
    },
    source: {
      kind: 'github-latest',
      owner: 'obsidianmd',
      repo: 'obsidian-releases',
      assetPattern: 'Obsidian-.*\\.AppImage',
    },
  },
  'jetbrains-toolbox': {
    packageName: 'jetbrains-toolbox',
    installDir: '/opt/jetbrains-toolbox',
    binaryName: 'jetbrains-toolbox',
    archive: true,
    desktop: {
      name: 'JetBrains Toolbox',
      comment: 'Manage your IDEs',
      icon: 'jetbrains-toolbox',
      categories: 'Development;IDE;',
    },
    source: { kind: 'jetbrains', code: 'TBA' },
  },
};

function fetchJson(url: string): unknown | null {
  const res = spawnSync('curl', ['-fsSL', '--max-time', '30', url], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });

  if (res.status !== 0) {
    return null;
  }

  try {
    return JSON.parse(res.stdout ?? '');
  } catch {
    return null;
  }
}

function resolveAppImageUrl(spec: AppImageSpec): string | null {
  const src = spec.source;

  if (src?.kind === 'github-latest' && src.owner && src.repo) {
    const data = fetchJson(`https://api.github.com/repos/${src.owner}/${src.repo}/releases/latest`);
    if (data && typeof data === 'object' && 'assets' in data) {
      const assets = (data as { assets?: Array<{ name?: string; browser_download_url?: string }> }).assets ?? [];
      const pattern = src.assetPattern ?? '.*';
      const matches = assets.filter((asset) => asset.name && new RegExp(pattern, 'i').test(asset.name));
      // Prefer the x86_64 build: skip ARM artifacts such as *-arm64.AppImage.
      const archPattern = /arm64|aarch64|armhf/i;
      const match = matches.find((asset) => !archPattern.test(asset.name ?? '')) ?? matches[0];
      if (match?.browser_download_url) {
        return match.browser_download_url;
      }
    }
  }

  if (src?.kind === 'jetbrains' && src.code) {
    const data = fetchJson(`https://data.services.jetbrains.com/products/releases?code=${src.code}&latest=true&type=release`);
    if (data && typeof data === 'object') {
      const releases = (data as Record<string, Array<{ downloads?: { linux?: { link?: string } } }>>)[src.code] ?? [];
      const link = releases[0]?.downloads?.linux?.link;
      if (link) {
        return link;
      }
    }
  }

  return spec.fallbackUrl ?? null;
}

function buildAppImageInstallCommand(spec: AppImageSpec): InstallCommand | null {
  const url = resolveAppImageUrl(spec);
  if (!url) {
    return null;
  }

  const execPath = `${spec.installDir}/${spec.binaryName}`;

  const script = [
    'set -e',
    `mkdir -p "${spec.installDir}"`,
    `echo "Downloading ${spec.desktop.name}..."`,
    `curl -fL --retry 3 -o "${spec.installDir}/download" "${url}"`,
  ];

  if (spec.archive) {
    script.push(
      `cd "${spec.installDir}"`,
      'tar -xzf download',
      'rm -f download',
      `BIN=$(find . -type f -name '${spec.binaryName}' | head -n 1)`,
      '[ -n "$BIN" ] || { echo "Executable not found inside the archive"; exit 1; }',
      `mv "$BIN" "${execPath}"`,
    );
  } else {
    script.push(`mv "${spec.installDir}/download" "${execPath}"`);
  }

  script.push(`chmod +x "${execPath}"`);
  script.push(`cat > /usr/share/applications/${spec.packageName}.desktop <<'TWISTUM_DESKTOP_EOF'`);
  script.push('[Desktop Entry]', 'Type=Application', `Name=${spec.desktop.name}`);
  if (spec.desktop.comment) {
    script.push(`Comment=${spec.desktop.comment}`);
  }
  if (spec.desktop.icon) {
    script.push(`Icon=${spec.desktop.icon}`);
  }
  script.push('Terminal=false');
  if (spec.desktop.categories) {
    script.push(`Categories=${spec.desktop.categories}`);
  }
  script.push('TWISTUM_DESKTOP_EOF');

  const priv = getPrivilegedCommand('bash', ['-lc', script.join('\n')]);
  if (!priv) {
    return null;
  }

  return {
    description: `appimage install: ${spec.desktop.name}`,
    command: priv.command,
    args: priv.args,
    packageCount: 1,
  };
}

// ---------- Third-party repositories ----------

type RepositorySpec = {
  keyringName: string;
  listName: string;
  keyUrl: string;
  repoUrl: string; // may contain __CODENAME__ / __VERSION_ID__ placeholders
  suite: string; // literal, or __CODENAME__
  components: string[];
};

const repositorySpecs: Record<string, RepositorySpec> = {
  glab: {
    keyringName: 'gitlab-gitlab-cli',
    listName: 'gitlab-gitlab-cli',
    keyUrl: 'https://packages.gitlab.com/gitlab/gitlab-cli/gpgkey',
    repoUrl: 'https://packages.gitlab.com/gitlab/gitlab-cli/debian/',
    suite: '__CODENAME__',
    components: ['main'],
  },
  'dotnet-sdk': {
    keyringName: 'microsoft',
    listName: 'microsoft-prod',
    keyUrl: 'https://packages.microsoft.com/keys/microsoft.asc',
    repoUrl: 'https://packages.microsoft.com/debian/__VERSION_ID__/prod',
    suite: '__CODENAME__',
    components: ['main'],
  },
  syncthing: {
    keyringName: 'syncthing',
    listName: 'syncthing',
    keyUrl: 'https://syncthing.net/release-key.txt',
    repoUrl: 'https://apt.syncthing.net/',
    suite: 'syncthing',
    components: ['stable'],
  },
};

function buildRepositoryInstallCommands(packageNames: string[]): InstallCommand[] | null {
  const commands: InstallCommand[] = [];
  const plainApt: string[] = [];

  for (const name of packageNames) {
    const spec = repositorySpecs[name];

    if (!spec) {
      plainApt.push(name);
      continue;
    }

    const repoUrl = spec.repoUrl
      .replaceAll('__CODENAME__', '${CODENAME}')
      .replaceAll('__VERSION_ID__', '${VERSION_ID}');
    const suite = spec.suite === '__CODENAME__' ? '${CODENAME}' : spec.suite;
    const keyringPath = `/usr/share/keyrings/${spec.keyringName}-archive-keyring.gpg`;

    const script = [
      'set -e',
      `CODENAME=$(grep -E '^VERSION_CODENAME=' /etc/os-release | cut -d= -f2 | tr -d '"')`,
      `VERSION_ID=$(grep -E '^VERSION_ID=' /etc/os-release | cut -d= -f2 | tr -d '"')`,
      `[ -n "$CODENAME" ] || { echo "Could not detect Debian codename from /etc/os-release"; exit 1; }`,
      `echo "Adding repository: ${name}"`,
      `curl -fsSL "${spec.keyUrl}" | gpg --dearmor -o "${keyringPath}"`,
      `echo "deb [signed-by=${keyringPath}] ${repoUrl} ${suite} ${spec.components.join(' ')}" > /etc/apt/sources.list.d/${spec.listName}.list`,
      'apt-get update -qq',
    ];

    const priv = getPrivilegedCommand('bash', ['-lc', script.join('\n')]);
    if (!priv) {
      return null;
    }

    commands.push({
      description: `repository setup: ${name}`,
      command: priv.command,
      args: priv.args,
      packageCount: 0,
    });
  }

  if (plainApt.length > 0) {
    const aptCommand = getAptInstallCommand(plainApt);
    if (!aptCommand) {
      return null;
    }

    commands.push({
      description: 'apt-get install (repository packages without repository config)',
      command: aptCommand.command,
      args: aptCommand.args,
      packageCount: plainApt.length,
    });
  }

  return commands;
}

// ---------- System settings (language / timezone) ----------

function buildSettingsCommands(settings?: Record<string, string>): InstallCommand[] {
  const commands: InstallCommand[] = [];

  const timezone = settings?.timezone;
  if (timezone) {
    const script = [
      'set -e',
      `TZ=${JSON.stringify(timezone)}`,
      'if command -v timedatectl >/dev/null 2>&1; then',
      '  timedatectl set-timezone "$TZ"',
      'else',
      '  printf \'%s\\n\' "$TZ" > /etc/timezone',
      '  ln -sf "/usr/share/zoneinfo/$TZ" /etc/localtime',
      'fi',
    ].join('\n');

    const priv = getPrivilegedCommand('bash', ['-lc', script]);
    if (priv) {
      commands.push({ description: `apply timezone (${timezone})`, command: priv.command, args: priv.args, packageCount: 0 });
    }
  }

  const language = settings?.language;
  if (language) {
    const script = [
      'set -e',
      `LOCALE=${JSON.stringify(language)}`,
      'GEN=/etc/locale.gen',
      'if [ -f "$GEN" ]; then',
      '  if ! grep -qE "^${LOCALE}[[:space:]]" "$GEN"; then',
      '    if grep -qE "^# ${LOCALE}[[:space:]]" "$GEN"; then',
      '      sed -i -E "s/^# ${LOCALE}[[:space:]]/${LOCALE} /" "$GEN"',
      '    else',
      '      printf \'%s UTF-8\\n\' "$LOCALE" >> "$GEN"',
      '    fi',
      '  fi',
      '  if command -v locale-gen >/dev/null 2>&1; then',
      '    locale-gen "$LOCALE"',
      '  fi',
      'fi',
      'if command -v update-locale >/dev/null 2>&1; then',
      '  update-locale LANG="$LOCALE"',
      'else',
      '  printf \'LANG=%s\\n\' "$LOCALE" > /etc/default/locale',
      'fi',
    ].join('\n');

    const priv = getPrivilegedCommand('bash', ['-lc', script]);
    if (priv) {
      commands.push({ description: `apply locale (${language})`, command: priv.command, args: priv.args, packageCount: 0 });
    }
  }

  return commands;
}

function buildInstallCommands(payload?: InstallPayload): InstallCommand[] | null {
  const commands: InstallCommand[] = buildSettingsCommands(payload?.settings);

  if (!payload || !Array.isArray(payload.packages) || payload.packages.length === 0) {
    return commands.length > 0 ? commands : null;
  }

  const aptPackages: string[] = [];
  const flatpakPackages: string[] = [];
  const repositoryPackages: string[] = [];
  const appimagePackages: string[] = [];
  const unsupportedPackages: string[] = [];

  for (const item of payload.packages) {
    const packageName = item.package ?? item.name ?? '';
    const source = String(item.source ?? 'apt').toLowerCase();
    if (!packageName) {
      continue;
    }

    if (source === 'apt') {
      aptPackages.push(packageName);
      continue;
    }

    if (source === 'repository') {
      repositoryPackages.push(packageName);
      continue;
    }

    if (source === 'flatpak') {
      flatpakPackages.push(packageName);
      continue;
    }

    if (source === 'appimage') {
      appimagePackages.push(packageName);
      continue;
    }

    unsupportedPackages.push(packageName);
  }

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

  if (repositoryPackages.length > 0) {
    const repoCommands = buildRepositoryInstallCommands(repositoryPackages);
    if (!repoCommands) {
      return null;
    }

    commands.push(...repoCommands);
  }

  if (flatpakPackages.length > 0) {
    const flatpakCommand = getFlatpakInstallCommand(flatpakPackages);
    if (!flatpakCommand) {
      return null;
    }

    commands.push(flatpakCommand);
  }

  if (appimagePackages.length > 0) {
    for (const packageName of appimagePackages) {
      const spec = appimageSpecs[packageName];
      const command = spec ? buildAppImageInstallCommand(spec) : null;

      if (!command) {
        commands.push({
          description: 'appimage install (unavailable)',
          command: 'bash',
          args: ['-lc', `echo "No AppImage installer is available for: ${packageName}" >&2; exit 1`],
          packageCount: 1,
        });
        continue;
      }

      commands.push(command);
    }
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
    sendInstallStatus(event, { state: 'failed', message: 'No installation commands are available for the selected packages.' });
    return;
  }

  const totalPackages = payload && Array.isArray(payload.packages) ? payload.packages.length : commands.reduce((s, c) => s + (c.packageCount ?? 1), 0);
  let completedPackages = 0;

  // Report the detected authorization mode to the renderer
  const mode = getAdminMode();
  event.sender.send('install-log', `Authorization mode: ${mode ?? 'none'}\n`);
  sendInstallStatus(event, { state: 'running', message: 'Checking administrator rights' });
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
      writeSetupState(payload);
      sendInstallStatus(event, { state: 'success', message: 'Installation completed successfully.' });
      return;
    }

    const commandSpec = commands[index];
    event.sender.send('install-log', `Running ${commandSpec.description}: ${commandSpec.command} ${commandSpec.args.join(' ')}\n`);
    sendInstallStatus(event, { state: 'running', message: commandSpec.description });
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
      sendInstallStatus(event, { state: 'failed', message: `Command exited with code ${code}.` });
    });

    child.on('error', (error: Error) => {
      event.sender.send('install-log', `Failed to start the command: ${error.message}\n`);
      sendInstallStatus(event, { state: 'failed', message: `Failed to start the command: ${error.message}` });
    });
  };

  runNext(0);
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
  runInstallCommands(commands, event, payload);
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