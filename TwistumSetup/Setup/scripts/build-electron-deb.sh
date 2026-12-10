#!/usr/bin/env bash
# Build a system-wide Electron deb from the official release. With several
# Electron apps planned for the OS, a single shared runtime (this package)
# beats bundling Electron into every app: apps just declare
#   Depends: electron (>= N)
# and install from the distro repo as usual.
#
# Usage: scripts/build-electron-deb.sh [VERSION]
#   VERSION defaults to the electron devDependency pinned in package.json.
# Output: electron_<version>_amd64.deb in the project root.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)

# Resolve the version: explicit argument, or the one this project is built with.
if [ -n "${1:-}" ]; then
	VER="$1"
else
	VER=$(node -e "console.log(require('./package.json').devDependencies.electron.replace(/[^0-9.]/g, ''))")
fi

ARCH="amd64"
PKG="electron"
OUTDIR="$ROOT/dist-electron"
URL="https://github.com/electron/electron/releases/download/v${VER}/electron-v${VER}-linux-x64.zip"

rm -rf "$OUTDIR"
mkdir -p "$OUTDIR/usr/lib/$PKG"
mkdir -p "$OUTDIR/usr/bin"
mkdir -p "$OUTDIR/DEBIAN"

echo "==> Electron version: $VER"
echo "==> Downloading $URL"
curl -fL --retry 3 -o /tmp/electron-dl.zip "$URL"

echo "==> Extracting"
# python3 ships with every system; avoids a hard dependency on unzip.
python3 -m zipfile -e /tmp/electron-dl.zip "$OUTDIR/usr/lib/$PKG/"
rm -f /tmp/electron-dl.zip

# The sandbox helper must be setuid root for the Chromium sandbox to work
# when Electron runs as a normal user.
chmod 4755 "$OUTDIR/usr/lib/$PKG/chrome-sandbox"
chmod 755 "$OUTDIR/usr/lib/$PKG/electron"

# Convenience launcher on PATH.
ln -s "/usr/lib/$PKG/electron" "$OUTDIR/usr/bin/$PKG"

# Ubuntu 24.04 (noble) renamed several of these to -t64 variants; both are
# listed as alternatives so the package installs on noble and older releases.
cat > "$OUTDIR/DEBIAN/control" <<EOF
Package: $PKG
Version: $VER
Section: devel
Priority: optional
Architecture: $ARCH
Depends: libasound2 | libasound2t64, libatk-bridge2.0-0 | libatk-bridge2.0-0t64,
 libatk1.0-0 | libatk1.0-0t64, libatspi2.0-0 | libatspi2.0-0t64,
 libc6, libcairo2, libcups2 | libcups2t64, libdbus-1-3, libdrm2,
 libexpat1, libgbm1, libglib2.0-0 | libglib2.0-0t64,
 libgtk-3-0 | libgtk-3-0t64, libnspr4, libnss3, libpango-1.0-0,
 libx11-6, libxcb1, libxcomposite1, libxdamage1, libxext6, libxfixes3,
 libxkbcommon0, libxrandr2, libxss1, libxtst6, xdg-utils, zlib1g
Maintainer: Twistum <a87565843@gmail.com>
Description: Electron - cross-platform desktop runtime (shared system build)
Provides: electron-runtime
EOF

dpkg-deb --build "$OUTDIR" "${PKG}_${VER}_${ARCH}.deb"
echo "Built ${PKG}_${VER}_${ARCH}.deb"
