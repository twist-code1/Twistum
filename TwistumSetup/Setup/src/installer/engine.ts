import { spawn, spawnSync } from 'node:child_process';

// ---------- Types ----------

export type PackageItem = {
  id?: string;
  package?: string;
  name?: string;
  source?: string;
};

export type InstallPayload = {
  packages?: PackageItem[];
  profiles?: string[];
  settings?: Record<string, string>;
};

export type InstallCommand = {
  description: string;
  command: string;
  args: string[];
  packageCount?: number;
};

export type InstallStatusEvent = {
  state: 'waiting' | 'running' | 'success' | 'failed';
  message?: string;
};

export type InstallProgress = {
  index: number;
  total: number;
  percent: number;
  description?: string;
};

export type InstallHandlers = {
  onLog: (text: string) => void;
  onStatus: (status: InstallStatusEvent) => void;
  onProgress: (progress: InstallProgress) => void;
  onComplete?: (payload?: InstallPayload) => void;
};

// ---------- Size estimation ----------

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

export function estimateInstallSize(payload?: InstallPayload): number {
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

// ---------- Privilege handling ----------

export function getAdminMode(): 'root' | 'pkexec' | 'sudo' | null {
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

export function checkPkexecUsable(): boolean {
  try {
    const res = spawnSync('pkexec', ['--version'], { stdio: 'ignore' });
    return res.status === 0 || res.status === null;
  } catch {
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

export function getPrivilegedCommand(baseCommand: string, baseArgs: string[]): { command: string; args: string[] } | null {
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

// ---------- Flatpak installs ----------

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

  // Install each package individually so one failing package (e.g. a broken
  // apply_extra step) does not block the others from being installed; the
  // step still fails overall, but the remaining packages stay installed and
  // are skipped on a retry.
  const loop = packageNames
    .map((pkg) => `flatpak install -y $SCOPE flathub ${pkg} || { echo "Failed to install flatpak package: ${pkg}" >&2; exit 1; }`)
    .join('\n');

  const script = [
    'set -e',
    'if [ "$(id -u)" = "0" ]; then',
    '  flatpak remote-add --if-not-exists --system flathub https://flathub.org/repo/flathub.flatpakrepo',
    '  SCOPE=--system',
    'else',
    '  flatpak remote-add --if-not-exists --user flathub https://flathub.org/repo/flathub.flatpakrepo',
    '  SCOPE=--user',
    'fi',
    loop,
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
    // Re-installs must start from a clean dir: a previous extraction leaves a
    // flattened tree and/or a versioned wrapper directory behind, and the
    // flattening below only applies when exactly one directory is present.
    `rm -rf "${spec.installDir}"/* "${spec.installDir}"/.[!.]* 2>/dev/null || true`,
    `echo "Downloading ${spec.desktop.name}..."`,
    `curl -fL --retry 3 -o "${spec.installDir}/download" "${url}"`,
  ];

  if (spec.archive) {
    // -C makes the extraction target explicit: it works regardless of the
    // current working directory (and of quirks in sandboxed/rootfs setups
    // that mis-resolve relative paths during extraction). Then flatten a
    // single wrapping directory so the binary keeps its bundled resources
    // (libs, jre) next to it inside the install dir.
    script.push(
      `cd "${spec.installDir}"`,
      `tar -xzf download -C "${spec.installDir}"`,
      'rm -f download',
      'shopt -s dotglob',
      'D=$(find . -mindepth 1 -maxdepth 1 -type d | head -n 1)',
      'if [ -n "$D" ] && [ "$(find . -mindepth 1 -maxdepth 1 -type d | wc -l)" = "1" ]; then',
      '  mv "$D"/* . 2>/dev/null || true',
      '  rmdir "$D" 2>/dev/null || true',
      'fi',
      'shopt -u dotglob',
      `BIN=$(find . -type f -name '${spec.binaryName}' | head -n 1 | sed 's|^\./||')`,
      '[ -n "$BIN" ] || { echo "Executable not found inside the archive"; exit 1; }',
      `EXEC="${spec.installDir}/$BIN"`,
    );
  } else {
    script.push(`mv "${spec.installDir}/download" "${execPath}"`);
    script.push(`EXEC="${execPath}"`);
  }

  script.push(`chmod +x "$EXEC"`);
  // /usr/share/applications may not exist on minimal systems (containers).
  script.push('mkdir -p /usr/share/applications');
  // Unquoted heredoc delimiter so $EXEC expands to the real launcher path.
  script.push(`cat > /usr/share/applications/${spec.packageName}.desktop <<TWISTUM_DESKTOP_EOF`);
  script.push('[Desktop Entry]', 'Type=Application', `Name=${spec.desktop.name}`);
  if (spec.desktop.comment) {
    script.push(`Comment=${spec.desktop.comment}`);
  }
  if (spec.desktop.icon) {
    script.push(`Icon=${spec.desktop.icon}`);
  }
  script.push(`Exec=$EXEC`);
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
  'dotnet-sdk': {
    keyringName: 'microsoft',
    listName: 'microsoft-prod',
    keyUrl: 'https://packages.microsoft.com/keys/microsoft.asc',
    // __DISTRO__ expands to the /etc/os-release ID (debian|ubuntu): the
    // Microsoft repo uses a different path prefix per distro.
    repoUrl: 'https://packages.microsoft.com/__DISTRO__/__VERSION_ID__/prod',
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

function buildRepositoryInstallCommands(items: PackageItem[]): InstallCommand[] | null {
  const commands: InstallCommand[] = [];
  // Every repository package must also be installed via apt after its
  // repository (or the distro's own repos) has been configured; otherwise
  // only the repo config would be written and the package silently skipped.
  const toInstall: string[] = [];

  for (const item of items) {
    const packageName = item.package ?? item.name ?? '';
    if (!packageName) {
      continue;
    }

    // The spec keys are the catalog ids (e.g. 'dotnet-sdk'), which are stable
    // across version bumps, while the apt package name may be versioned
    // (e.g. 'dotnet-sdk-10.0'). Fall back to the package name for payloads
    // that only carry the package field.
    const name = item.id ?? packageName;
    const spec = repositorySpecs[name];

    if (!spec) {
      toInstall.push(packageName);
      continue;
    }

    const repoUrl = spec.repoUrl
      .replaceAll('__CODENAME__', '${CODENAME}')
      .replaceAll('__VERSION_ID__', '${VERSION_ID}')
      .replaceAll('__DISTRO__', '${DISTRO}');
    const suite = spec.suite === '__CODENAME__' ? '${CODENAME}' : spec.suite;
    const keyringPath = `/usr/share/keyrings/${spec.keyringName}-archive-keyring.gpg`;

    const script = [
      'set -e',
      `CODENAME=$(grep -E '^VERSION_CODENAME=' /etc/os-release | cut -d= -f2 | tr -d '"')`,
      `VERSION_ID=$(grep -E '^VERSION_ID=' /etc/os-release | cut -d= -f2 | tr -d '"')`,
      `DISTRO=$(grep -E '^ID=' /etc/os-release | cut -d= -f2 | tr -d '"')`,
      `[ -n "$CODENAME" ] || { echo "Could not detect Debian codename from /etc/os-release"; exit 1; }`,
      `echo "Adding repository: ${name}"`,
      `curl -fsSL "${spec.keyUrl}" | gpg --batch --no-tty --yes --dearmor -o "${keyringPath}"`,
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

    toInstall.push(packageName);
  }

  if (toInstall.length > 0) {
    const aptCommand = getAptInstallCommand(toInstall);
    if (!aptCommand) {
      return null;
    }

    const hasRepos = toInstall.some((name) => Boolean(repositorySpecs[name]));
    commands.push({
      description: hasRepos ? 'apt-get install (repository packages)' : 'apt-get install (repository packages without repository config)',
      command: aptCommand.command,
      args: aptCommand.args,
      packageCount: toInstall.length,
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
      'if command -v timedatectl >/dev/null 2>&1 && timedatectl set-timezone "$TZ" 2>/dev/null; then',
      '  :',
      'else',
      '  # No systemd (containers, minimal chroots): write the zone files directly.',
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
      "      printf '%s UTF-8\\n' \"$LOCALE\" >> \"$GEN\"",
      '    fi',
      '  fi',
      '  if command -v locale-gen >/dev/null 2>&1; then',
      '    locale-gen "$LOCALE"',
      '  fi',
      'fi',
      'if command -v update-locale >/dev/null 2>&1; then',
      '  update-locale LANG="$LOCALE"',
      'else',
      "  printf 'LANG=%s\\n' \"$LOCALE\" > /etc/default/locale",
      'fi',
    ].join('\n');

    const priv = getPrivilegedCommand('bash', ['-lc', script]);
    if (priv) {
      commands.push({ description: `apply locale (${language})`, command: priv.command, args: priv.args, packageCount: 0 });
    }
  }

  return commands;
}

// ---------- Command building ----------

export function buildInstallCommands(payload?: InstallPayload): InstallCommand[] | null {
  const commands: InstallCommand[] = buildSettingsCommands(payload?.settings);

  if (!payload || !Array.isArray(payload.packages) || payload.packages.length === 0) {
    return commands.length > 0 ? commands : null;
  }

  const aptPackages: string[] = [];
  const flatpakPackages: string[] = [];
  const repositoryPackages: PackageItem[] = [];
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
      repositoryPackages.push(item);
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

// ---------- Execution ----------

export function runInstallCommands(commands: InstallCommand[], handlers: InstallHandlers, payload?: InstallPayload): void {
  const { onLog, onStatus, onProgress, onComplete } = handlers;

  if (commands.length === 0) {
    onLog('No installation commands are available for the selected packages.\n');
    onStatus({ state: 'failed', message: 'No installation commands are available for the selected packages.' });
    return;
  }

  const totalPackages = payload && Array.isArray(payload.packages) ? payload.packages.length : commands.reduce((s, c) => s + (c.packageCount ?? 1), 0);
  let completedPackages = 0;

  // Report the detected authorization mode to the renderer
  const mode = getAdminMode();
  onLog(`Authorization mode: ${mode ?? 'none'}\n`);
  onStatus({ state: 'running', message: 'Checking administrator rights' });
  if (mode === 'sudo') {
    onLog('Note: sudo may prompt for a password which cannot be entered from this GUI. Consider running the app with elevated privileges or ensuring passwordless sudo.\n');
  }
  if (mode === 'pkexec' && !checkPkexecUsable()) {
    onLog('Warning: pkexec detected but appears unusable in this environment. The installer may fail to prompt for authorization.\n');
  }

  const runNext = (index: number) => {
    if (index >= commands.length) {
      onLog('\nInstallation completed successfully.\n');
      // final progress
      onProgress({ index: commands.length, total: commands.length, percent: 100, description: 'Completed' });
      onComplete?.(payload);
      onStatus({ state: 'success', message: 'Installation completed successfully.' });
      return;
    }

    const commandSpec = commands[index];
    onLog(`Running ${commandSpec.description}: ${commandSpec.command} ${commandSpec.args.join(' ')}\n`);
    onStatus({ state: 'running', message: commandSpec.description });
    // notify renderer about command start (compute percent by packages completed)
    onProgress({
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
      onLog(text);
      // every chunk advances the progress a bit, capped to endPercent
      chunkCount += 1;
      const steps = 8; // number of micro steps between start and end
      const step = Math.max(1, Math.floor((endPercent - startPercent) / steps));
      const next = Math.min(endPercent, lastPercent + step);
      if (next !== lastPercent) {
        lastPercent = next;
        onProgress({
          index,
          total: commands.length,
          percent: next,
          description: commandSpec.description,
        });
      }
    });

    child.stderr.on('data', (data: Buffer | string) => {
      // stderr is not always an error (e.g. curl progress bars); pass it
      // through and let the exit code decide whether the step failed.
      onLog(data.toString());
    });

    child.on('close', (code) => {
      if (code === 0) {
        // increment completedPackages by the number of packages this command handled
        completedPackages += commandSpec.packageCount ?? 1;
        const percent = Math.min(100, Math.round((completedPackages / Math.max(totalPackages, 1)) * 100));
        onProgress({
          index: index + 1,
          total: commands.length,
          percent,
          description: commandSpec.description,
        });

        runNext(index + 1);
        return;
      }

      onLog(`\nCommand exited with code ${code}.\n`);
      onStatus({ state: 'failed', message: `Command exited with code ${code}.` });
    });

    child.on('error', (error: Error) => {
      onLog(`Failed to start the command: ${error.message}\n`);
      onStatus({ state: 'failed', message: `Failed to start the command: ${error.message}` });
    });
  };

  runNext(0);
}
