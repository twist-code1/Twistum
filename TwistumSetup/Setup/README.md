# Twistum Setup

First-boot system setup wizard for Twistum OS. A desktop installer that walks the
user through region/language settings, use-case profiles, and software selection,
then applies the choices to the system.

Built with Electron + React + TypeScript + Vite.

## Wizard flow

```
Welcome → Region & Language → Profile → Setup / Customize → Summary → Installation → Completion
```

- **Region & Language** — language, region, and timezone. Applied to the system at
  install time (see below).
- **Profile** — Development / Gaming / Study / General. Prefills package suggestions.
- **Setup / Customize** — pick the components to install; profiles only prefill,
  the user stays in control.
- **Installation** — runs the install steps with a live progress bar and a terminal
  log, then records the completed state.

## What the installer actually does

1. **Applies system settings** (when chosen):
   - timezone via `timedatectl set-timezone` (fallback: `/etc/timezone` + `/etc/localtime` symlink),
   - locale: enables the entry in `/etc/locale.gen`, runs `locale-gen`, then
     `update-locale LANG=…`.
2. **Installs packages** from different sources:
   - `apt` — plain `apt-get install`,
   - `repository` — adds a third-party apt repository first (GitLab CLI, .NET SDK,
     Syncthing), then installs,
   - `flatpak` — ensures the Flathub remote, then `flatpak install` (system-wide
     when running with root, user-scope otherwise),
   - `appimage` — downloads and installs AppImages (Obsidian, JetBrains Toolbox).

Privileges are detected automatically: root → run directly, `pkexec` → prompt via
PolicyKit, `sudo` → prompt via sudo.

## Development

Requirements: Node.js 20+, npm.

```bash
npm install
npm run electron:dev     # Vite + TypeScript watchers + Electron with HMR
npm run dev              # renderer only (Vite dev server)
```

## Build & package

```bash
npm run build            # renderer (Vite) + main/preload (tsc)
npm run lint             # oxlint
npm run build:deb        # custom .deb via scripts/build-deb.sh (uses system electron)
npm run dist             # electron-builder: AppImage + deb (bundles electron)
```

The custom `build:deb` script produces a deb that depends on the system `electron`
package and is meant for the Twistum OS image; it also installs an
`/etc/xdg/autostart` entry so the wizard launches on the first login.

## CLI

The `bin/twistum` stub is installed to `/usr/bin/twistum`:

```bash
twistum install   # launch the GUI installer
twistum update    # not implemented yet
twistum doctor    # diagnostics (placeholder)
```

## Persisted state

- The completed setup is written to `setup-data.json` + a `setup-complete` marker:
  - system-wide in `/var/lib/twistum/`,
  - per-user in the Electron `appData` directory (written without extra privileges).
- The app exits immediately at startup if setup is already complete, so the
  autostart entry never shows the wizard again.
- Renderer progress is snapshotted to `localStorage` (`twistum-setup-data`) and is
  restored on the next launch; restored data is validated against the current
  catalog, so stale or unknown entries are dropped.

### Environment variables (development/testing)

| Variable | Effect |
| --- | --- |
| `TWISTUM_SETUP_STATE_DIR` | Override the system state dir (e.g. a temp dir). |
| `TWISTUM_SETUP_FORCE` | Run the wizard even if setup is already complete. |
| `VITE_DEV_SERVER_URL` | Point Electron at a running Vite dev server. |

## Container e2e testing of the install engine

The install engine lives in `src/installer/engine.ts` as a pure Node module
(no Electron imports), so the real install flow can be executed end-to-end
inside an isolated rootfs without touching the host system:

1. Pull a base rootfs (e.g. Ubuntu 24.04) and unpack it to a directory.
2. Run a small Node driver that imports the compiled engine and calls
   `buildInstallCommands(payload)` + `runInstallCommands(...)` with the desired
   packages and settings.
3. The driver runs the real commands (`apt-get`, `flatpak`, `gpg`, `tar`, …)
   inside the rootfs via `proot -0 -R <rootfs>` (user-mode root, no kernel
   namespaces needed).

This is how the catalog sources (apt / repository / flatpak / appimage) and the
settings steps were verified and how several real bugs were found (repository
packages never installed, dead GitLab repo, wrong Microsoft repo path for
Ubuntu, AppImage resources separated from their launcher, headless gpg).

Useful proot notes (learned the hard way):

- Use a proot built with **statx translation** (the stock 5.1.0 binary maps
  `statx` through to the host, so files that only exist in the rootfs show up
  as missing). Building 5.4.0 from source with the bundled talloc works.
- Pass `-0` so `id -u`/`process.getuid()` report root; otherwise the engine
  picks no admin mode and apt steps never run.
- proot auto-binds the host `/etc/localtime`; to test the timezone fallback,
  bind a plain (non-symlink!) file over it: `-b /tmp/x/localtime:/etc/localtime`.
- User namespaces (bwrap) don't work under proot, so flatpak apps with an
  `apply_extra` step (e.g. VS Code) fail in the container but install fine on
  a real kernel.

## Project structure

```
main.ts                    Electron main: thin adapter wiring the engine to IPC
src/installer/engine.ts    install engine: command building + execution (pure Node)
preload.ts                 contextBridge API exposed as window.electronAPI
src/sections/              one component per wizard step
src/data/setupCatalog.ts   package catalog (id, source, apt/flatpak name, profiles)
src/data/regions.ts        languages, regions, timezones
src/data/onboarding.ts     profile options
src/lib/setupStore.ts      localStorage persistence + validation
src/lib/packages.ts        profile selection persistence (legacy key)
src/hooks/                 wizard step + profile selection state
scripts/build-deb.sh       custom deb packaging
```

## Known limitations

- `twistum update` and `twistum doctor` in the CLI are placeholders.
- Package size estimates are fallback heuristics per source.
- The deb depends on a system-installed `electron`; the electron-builder `dist`
  target bundles its own runtime instead.
