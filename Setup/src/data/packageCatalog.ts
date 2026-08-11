export type PackageSource = 'apt' | 'flatpak' | 'repository' | 'appimage'

export type PackageItem = {
  id: string
  name: string
  description: string
  category: string
  source: PackageSource
  package: string
}

const developmentPackages: PackageItem[] = [
  { id: 'git', name: 'Git', description: 'Version control system.', category: 'Development', source: 'apt', package: 'git' },
  { id: 'github-cli', name: 'GitHub CLI', description: 'GitHub workflows from the terminal.', category: 'Development', source: 'apt', package: 'gh' },
  { id: 'nodejs', name: 'Node.js', description: 'JavaScript runtime for modern tooling.', category: 'Development', source: 'apt', package: 'nodejs' },
  { id: 'python', name: 'Python', description: 'General-purpose language and scripting.', category: 'Development', source: 'apt', package: 'python3' },
  { id: 'rust', name: 'Rust', description: 'Systems language with cargo tooling.', category: 'Development', source: 'repository', package: 'rustup' },
  { id: 'go', name: 'Go', description: 'Fast compiled language for backend work.', category: 'Development', source: 'apt', package: 'golang' },
  { id: 'java', name: 'Java', description: 'JDK for Java development.', category: 'Development', source: 'apt', package: 'default-jdk' },
  { id: 'cpp', name: 'C/C++', description: 'Native toolchain support.', category: 'Development', source: 'apt', package: 'build-essential' },
  { id: 'gcc', name: 'GCC', description: 'GNU compiler collection.', category: 'Development', source: 'apt', package: 'gcc' },
  { id: 'clang', name: 'Clang', description: 'LLVM-based compiler suite.', category: 'Development', source: 'apt', package: 'clang' },
  { id: 'cmake', name: 'CMake', description: 'Build system generator.', category: 'Development', source: 'apt', package: 'cmake' },
  { id: 'docker', name: 'Docker', description: 'Container runtime and tools.', category: 'Development', source: 'apt', package: 'docker.io' },
  { id: 'docker-compose', name: 'Docker Compose', description: 'Multi-container orchestration.', category: 'Development', source: 'apt', package: 'docker-compose-plugin' },
  { id: 'postgresql', name: 'PostgreSQL', description: 'Relational database server.', category: 'Development', source: 'apt', package: 'postgresql' },
  { id: 'sqlite', name: 'SQLite', description: 'Lightweight embedded database.', category: 'Development', source: 'apt', package: 'sqlite3' },
  { id: 'redis', name: 'Redis', description: 'In-memory data store.', category: 'Development', source: 'apt', package: 'redis-server' },
  { id: 'openjdk', name: 'OpenJDK', description: 'Open source Java runtime and tools.', category: 'Development', source: 'apt', package: 'openjdk-21-jdk' },
  { id: 'dotnet-sdk', name: '.NET SDK', description: 'Microsoft .NET development kit.', category: 'Development', source: 'repository', package: 'dotnet-sdk' },
  { id: 'vscode', name: 'VS Code', description: 'Popular source code editor.', category: 'Development', source: 'flatpak', package: 'com.visualstudio.code' },
  { id: 'vscodium', name: 'VSCodium', description: 'Open build of VS Code.', category: 'Development', source: 'flatpak', package: 'com.vscodium.codium' },
  { id: 'neovim', name: 'Neovim', description: 'Modern Vim-based editor.', category: 'Development', source: 'apt', package: 'neovim' },
  { id: 'vim', name: 'Vim', description: 'Classic modal text editor.', category: 'Development', source: 'apt', package: 'vim' },
  { id: 'jetbrains-toolbox', name: 'JetBrains Toolbox', description: 'JetBrains IDE manager.', category: 'Development', source: 'appimage', package: 'jetbrains-toolbox' },
]

const gamingPackages: PackageItem[] = [
  { id: 'steam', name: 'Steam', description: 'Gaming platform and library.', category: 'Gaming', source: 'flatpak', package: 'com.valvesoftware.Steam' },
  { id: 'heroic', name: 'Heroic Games Launcher', description: 'Launcher for Epic, GOG, and Amazon.', category: 'Gaming', source: 'flatpak', package: 'com.heroicgameslauncher.hgl' },
  { id: 'lutris', name: 'Lutris', description: 'Game manager for Linux.', category: 'Gaming', source: 'flatpak', package: 'net.lutris.Lutris' },
  { id: 'bottles', name: 'Bottles', description: 'Run Windows apps and games with Wine.', category: 'Gaming', source: 'flatpak', package: 'com.usebottles.bottles' },
  { id: 'proton', name: 'Proton', description: 'Compatibility layer for Windows games.', category: 'Gaming', source: 'repository', package: 'proton-ge' },
  { id: 'wine', name: 'Wine', description: 'Compatibility layer for Windows software.', category: 'Gaming', source: 'apt', package: 'wine' },
  { id: 'gamemode', name: 'GameMode', description: 'Optimizes system performance for games.', category: 'Gaming', source: 'apt', package: 'gamemode' },
  { id: 'mangohud', name: 'MangoHud', description: 'Overlay for FPS and performance stats.', category: 'Gaming', source: 'apt', package: 'mangohud' },
  { id: 'vulkan', name: 'Vulkan', description: 'Modern graphics API support.', category: 'Gaming', source: 'apt', package: 'vulkan-tools' },
  { id: 'obs', name: 'OBS Studio', description: 'Streaming and recording software.', category: 'Gaming', source: 'flatpak', package: 'com.obsproject.Studio' },
  { id: 'discord', name: 'Discord', description: 'Voice, chat, and communities.', category: 'Gaming', source: 'flatpak', package: 'com.discordapp.Discord' },
  { id: 'prism', name: 'Prism Launcher', description: 'Minecraft launcher and instance manager.', category: 'Gaming', source: 'flatpak', package: 'org.prismlauncher.PrismLauncher' },
  { id: 'minecraft-launcher', name: 'Minecraft Launcher', description: 'Official Minecraft launcher.', category: 'Gaming', source: 'flatpak', package: 'com.mojang.Minecraft' },
]

const studyPackages: PackageItem[] = [
  { id: 'libreoffice', name: 'LibreOffice', description: 'Office suite for documents and spreadsheets.', category: 'Study', source: 'flatpak', package: 'org.libreoffice.LibreOffice' },
  { id: 'firefox', name: 'Firefox', description: 'Web browser for research and study.', category: 'Study', source: 'flatpak', package: 'org.mozilla.firefox' },
  { id: 'chromium', name: 'Chromium', description: 'Open source web browser.', category: 'Study', source: 'flatpak', package: 'org.chromium.Chromium' },
  { id: 'okular', name: 'Okular', description: 'Document and PDF viewer.', category: 'Study', source: 'flatpak', package: 'org.kde.okular' },
  { id: 'obsidian', name: 'Obsidian', description: 'Markdown notes and knowledge base.', category: 'Study', source: 'appimage', package: 'obsidian' },
  { id: 'zotero', name: 'Zotero', description: 'Reference manager and citation tool.', category: 'Study', source: 'flatpak', package: 'org.zotero.Zotero' },
  { id: 'anki', name: 'Anki', description: 'Spaced repetition flashcards.', category: 'Study', source: 'flatpak', package: 'net.ankiweb.Anki' },
  { id: 'calibre', name: 'Calibre', description: 'E-book library manager.', category: 'Study', source: 'flatpak', package: 'com.calibre_ebook.calibre' },
  { id: 'gimp', name: 'GIMP', description: 'Image editor for study materials.', category: 'Study', source: 'flatpak', package: 'org.gimp.GIMP' },
  { id: 'vlc', name: 'VLC', description: 'Media player for lectures and media.', category: 'Study', source: 'flatpak', package: 'org.videolan.VLC' },
  { id: 'krita', name: 'Krita', description: 'Digital painting and illustration.', category: 'Study', source: 'flatpak', package: 'org.kde.krita' },
  { id: 'geogebra', name: 'GeoGebra', description: 'Math and geometry tool.', category: 'Study', source: 'flatpak', package: 'org.geogebra.GeoGebra' },
  { id: 'jupyter', name: 'Jupyter', description: 'Interactive notebooks for Python.', category: 'Study', source: 'repository', package: 'jupyter-notebook' },
  { id: 'python', name: 'Python', description: 'General-purpose language and scripting.', category: 'Study', source: 'apt', package: 'python3' },
  { id: 'octave', name: 'GNU Octave', description: 'Scientific computing environment.', category: 'Study', source: 'apt', package: 'octave' },
]

const creativePackages: PackageItem[] = [
  { id: 'gimp', name: 'GIMP', description: 'Raster image editor.', category: 'Creative', source: 'flatpak', package: 'org.gimp.GIMP' },
  { id: 'krita', name: 'Krita', description: 'Digital painting and illustration.', category: 'Creative', source: 'flatpak', package: 'org.kde.krita' },
  { id: 'inkscape', name: 'Inkscape', description: 'Vector graphics editor.', category: 'Creative', source: 'flatpak', package: 'org.inkscape.Inkscape' },
  { id: 'blender', name: 'Blender', description: '3D creation suite.', category: 'Creative', source: 'flatpak', package: 'org.blender.Blender' },
  { id: 'freecad', name: 'FreeCAD', description: 'Parametric 3D CAD modeler.', category: 'Creative', source: 'flatpak', package: 'org.freecad.FreeCAD' },
  { id: 'kdenlive', name: 'Kdenlive', description: 'Video editor for creative work.', category: 'Creative', source: 'flatpak', package: 'org.kde.kdenlive' },
  { id: 'obs', name: 'OBS Studio', description: 'Recording and streaming tools.', category: 'Creative', source: 'flatpak', package: 'com.obsproject.Studio' },
  { id: 'shotcut', name: 'Shotcut', description: 'Simple non-linear video editor.', category: 'Creative', source: 'flatpak', package: 'org.shotcut.Shotcut' },
  { id: 'audacity', name: 'Audacity', description: 'Audio recording and editing.', category: 'Creative', source: 'flatpak', package: 'org.audacityteam.Audacity' },
  { id: 'ardour', name: 'Ardour', description: 'Digital audio workstation.', category: 'Creative', source: 'flatpak', package: 'org.ardour.Ardour' },
]

const generalPackages: PackageItem[] = [
  { id: 'firefox', name: 'Firefox', description: 'Private and flexible web browser.', category: 'General', source: 'flatpak', package: 'org.mozilla.firefox' },
  { id: 'chromium', name: 'Chromium', description: 'Open source browser.', category: 'General', source: 'flatpak', package: 'org.chromium.Chromium' },
  { id: 'libreoffice', name: 'LibreOffice', description: 'Office suite for documents and spreadsheets.', category: 'General', source: 'flatpak', package: 'org.libreoffice.LibreOffice' },
  { id: 'vlc', name: 'VLC', description: 'Media player for common playback needs.', category: 'General', source: 'flatpak', package: 'org.videolan.VLC' },
  { id: 'thunderbird', name: 'Thunderbird', description: 'Email client and calendar.', category: 'General', source: 'flatpak', package: 'org.mozilla.Thunderbird' },
  { id: 'obsidian', name: 'Obsidian', description: 'Notes and knowledge management.', category: 'General', source: 'appimage', package: 'obsidian' },
  { id: 'keepassxc', name: 'KeePassXC', description: 'Password manager.', category: 'General', source: 'flatpak', package: 'org.keepassxc.KeePassXC' },
  { id: 'syncthing', name: 'Syncthing', description: 'File synchronization across devices.', category: 'General', source: 'repository', package: 'syncthing' },
]

const catalogByProfile: Record<string, PackageItem[]> = {
  Development: developmentPackages,
  Gaming: gamingPackages,
  Study: studyPackages,
  Creative: creativePackages,
  General: generalPackages,
}

export function getPackagesForProfiles(profiles: string[]) {
  const seen = new Set<string>()
  const merged: PackageItem[] = []

  for (const profile of profiles) {
    for (const item of catalogByProfile[profile] ?? []) {
      if (seen.has(item.id)) {
        continue
      }

      seen.add(item.id)
      merged.push(item)
    }
  }

  return merged
}
