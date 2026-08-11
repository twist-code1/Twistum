export type SetupPackage = {
  id: string
  name: string
  description: string
  source: 'apt' | 'flatpak' | 'repository' | 'appimage'
  package: string
  profiles: string[]
}

export type SetupCategory = {
  id: string
  title: string
  packages: SetupPackage[]
}

export const setupCategories: SetupCategory[] = [
  {
    id: 'ide-editors',
    title: 'IDE & Editors',
    packages: [
      {
        id: 'vscode',
        name: 'VS Code',
        description: 'Popular source code editor.',
        source: 'flatpak',
        package: 'com.visualstudio.code',
        profiles: ['Development'],
      },
      {
        id: 'vscodium',
        name: 'VSCodium',
        description: 'Open build of VS Code.',
        source: 'flatpak',
        package: 'com.vscodium.codium',
        profiles: ['Development'],
      },
      {
        id: 'neovim',
        name: 'Neovim',
        description: 'Modern Vim-based editor.',
        source: 'apt',
        package: 'neovim',
        profiles: ['Development'],
      },
      {
        id: 'vim',
        name: 'Vim',
        description: 'Classic modal text editor.',
        source: 'apt',
        package: 'vim',
        profiles: ['Development'],
      },
      {
        id: 'jetbrains-toolbox',
        name: 'JetBrains Toolbox',
        description: 'JetBrains IDE manager.',
        source: 'appimage',
        package: 'jetbrains-toolbox',
        profiles: ['Development'],
      },
    ],
  },
  {
    id: 'git-dev',
    title: 'Git & Development Tools',
    packages: [
      { id: 'git', name: 'Git', description: 'Version control system.', source: 'apt', package: 'git', profiles: ['Development'] },
      { id: 'github-cli', name: 'GitHub CLI', description: 'GitHub workflows from the terminal.', source: 'apt', package: 'gh', profiles: ['Development'] },
      { id: 'gitlab-cli', name: 'GitLab CLI', description: 'GitLab terminal workflows.', source: 'repository', package: 'glab', profiles: ['Development'] },
      { id: 'make', name: 'Make', description: 'Build automation utility.', source: 'apt', package: 'make', profiles: ['Development'] },
      { id: 'cmake', name: 'CMake', description: 'Build system generator.', source: 'apt', package: 'cmake', profiles: ['Development'] },
      { id: 'gcc', name: 'GCC', description: 'GNU compiler collection.', source: 'apt', package: 'gcc', profiles: ['Development'] },
      { id: 'clang', name: 'Clang', description: 'LLVM-based compiler suite.', source: 'apt', package: 'clang', profiles: ['Development'] },
      { id: 'docker', name: 'Docker', description: 'Container runtime and tools.', source: 'apt', package: 'docker.io', profiles: ['Development'] },
      { id: 'docker-compose', name: 'Docker Compose', description: 'Multi-container orchestration.', source: 'apt', package: 'docker-compose-plugin', profiles: ['Development'] },
    ],
  },
  {
    id: 'languages',
    title: 'Programming Languages',
    packages: [
      { id: 'nodejs', name: 'Node.js', description: 'JavaScript runtime for modern tooling.', source: 'apt', package: 'nodejs', profiles: ['Development'] },
      { id: 'python', name: 'Python', description: 'General-purpose language and scripting.', source: 'apt', package: 'python3', profiles: ['Development', 'Study'] },
      { id: 'rust', name: 'Rust', description: 'Systems language with cargo tooling.', source: 'repository', package: 'rustup', profiles: ['Development'] },
      { id: 'go', name: 'Go', description: 'Fast compiled language for backend work.', source: 'apt', package: 'golang', profiles: ['Development'] },
      { id: 'java', name: 'Java', description: 'JDK for Java development.', source: 'apt', package: 'default-jdk', profiles: ['Development'] },
      { id: 'cpp', name: 'C/C++', description: 'Native toolchain support.', source: 'apt', package: 'build-essential', profiles: ['Development'] },
      { id: 'dotnet-sdk', name: '.NET', description: '.NET SDK for development.', source: 'repository', package: 'dotnet-sdk', profiles: ['Development'] },
    ],
  },
  {
    id: 'databases',
    title: 'Databases',
    packages: [
      { id: 'postgresql', name: 'PostgreSQL', description: 'Relational database server.', source: 'apt', package: 'postgresql', profiles: ['Development'] },
      { id: 'sqlite', name: 'SQLite', description: 'Lightweight embedded database.', source: 'apt', package: 'sqlite3', profiles: ['Development'] },
      { id: 'redis', name: 'Redis', description: 'In-memory data store.', source: 'apt', package: 'redis-server', profiles: ['Development'] },
      { id: 'mysql', name: 'MySQL', description: 'Popular relational database.', source: 'apt', package: 'mysql-server', profiles: ['Development'] },
    ],
  },
  {
    id: 'browsers',
    title: 'Browsers',
    packages: [
      { id: 'firefox', name: 'Firefox', description: 'Private and flexible web browser.', source: 'flatpak', package: 'org.mozilla.firefox', profiles: ['Study', 'General'] },
      { id: 'chromium', name: 'Chromium', description: 'Open source browser.', source: 'flatpak', package: 'org.chromium.Chromium', profiles: ['Study', 'General'] },
    ],
  },
  {
    id: 'gaming',
    title: 'Gaming',
    packages: [
      { id: 'steam', name: 'Steam', description: 'Gaming platform and library.', source: 'flatpak', package: 'com.valvesoftware.Steam', profiles: ['Gaming'] },
      { id: 'heroic', name: 'Heroic', description: 'Launcher for Epic, GOG, and Amazon.', source: 'flatpak', package: 'com.heroicgameslauncher.hgl', profiles: ['Gaming'] },
      { id: 'lutris', name: 'Lutris', description: 'Game manager for Linux.', source: 'flatpak', package: 'net.lutris.Lutris', profiles: ['Gaming'] },
      { id: 'bottles', name: 'Bottles', description: 'Run Windows apps and games with Wine.', source: 'flatpak', package: 'com.usebottles.bottles', profiles: ['Gaming'] },
      { id: 'wine', name: 'Wine', description: 'Compatibility layer for Windows software.', source: 'apt', package: 'wine', profiles: ['Gaming'] },
      { id: 'proton', name: 'Proton', description: 'Compatibility layer for Windows games.', source: 'repository', package: 'proton-ge', profiles: ['Gaming'] },
      { id: 'gamemode', name: 'GameMode', description: 'Optimizes performance for games.', source: 'apt', package: 'gamemode', profiles: ['Gaming'] },
      { id: 'mangohud', name: 'MangoHud', description: 'Performance overlay for games.', source: 'apt', package: 'mangohud', profiles: ['Gaming'] },
    ],
  },
  {
    id: 'creative',
    title: 'Creative',
    packages: [
      { id: 'gimp', name: 'GIMP', description: 'Raster image editor.', source: 'flatpak', package: 'org.gimp.GIMP', profiles: ['Creative', 'Study'] },
      { id: 'krita', name: 'Krita', description: 'Digital painting and illustration.', source: 'flatpak', package: 'org.kde.krita', profiles: ['Creative', 'Study'] },
      { id: 'inkscape', name: 'Inkscape', description: 'Vector graphics editor.', source: 'flatpak', package: 'org.inkscape.Inkscape', profiles: ['Creative'] },
      { id: 'blender', name: 'Blender', description: '3D creation suite.', source: 'flatpak', package: 'org.blender.Blender', profiles: ['Creative'] },
      { id: 'kdenlive', name: 'Kdenlive', description: 'Video editor.', source: 'flatpak', package: 'org.kde.kdenlive', profiles: ['Creative'] },
      { id: 'audacity', name: 'Audacity', description: 'Audio recording and editing.', source: 'flatpak', package: 'org.audacityteam.Audacity', profiles: ['Creative'] },
    ],
  },
  {
    id: 'productivity',
    title: 'Productivity',
    packages: [
      { id: 'libreoffice', name: 'LibreOffice', description: 'Office suite for documents and spreadsheets.', source: 'flatpak', package: 'org.libreoffice.LibreOffice', profiles: ['Study', 'General'] },
      { id: 'obsidian', name: 'Obsidian', description: 'Notes and knowledge management.', source: 'appimage', package: 'obsidian', profiles: ['Study', 'General'] },
      { id: 'thunderbird', name: 'Thunderbird', description: 'Email client and calendar.', source: 'flatpak', package: 'org.mozilla.Thunderbird', profiles: ['General'] },
      { id: 'keepassxc', name: 'KeePassXC', description: 'Password manager.', source: 'flatpak', package: 'org.keepassxc.KeePassXC', profiles: ['General'] },
      { id: 'vlc', name: 'VLC', description: 'Media player for common playback needs.', source: 'flatpak', package: 'org.videolan.VLC', profiles: ['Study', 'General'] },
      { id: 'syncthing', name: 'Syncthing', description: 'File synchronization across devices.', source: 'repository', package: 'syncthing', profiles: ['General'] },
    ],
  },
]

export function getPackagesForProfiles(profiles: string[]) {
  const seen = new Set<string>()
  const merged: SetupPackage[] = []

  for (const category of setupCategories) {
    for (const item of category.packages) {
      if (!item.profiles.some((profile) => profiles.includes(profile))) {
        continue
      }

      if (seen.has(item.id)) {
        continue
      }

      seen.add(item.id)
      merged.push(item)
    }
  }

  return merged
}

export function getPackageById(id: string) {
  for (const category of setupCategories) {
    const found = category.packages.find((item) => item.id === id)
    if (found) return found
  }

  return null
}
