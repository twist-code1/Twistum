#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PKG=twistumsetup
VER=$(node -e "console.log(require('./package.json').version)")
OUTDIR="$ROOT/dist-deb"
rm -rf "$OUTDIR"
mkdir -p "$OUTDIR/DEBIAN"
mkdir -p "$OUTDIR/usr/share/$PKG"
mkdir -p "$OUTDIR/usr/bin"
mkdir -p "$OUTDIR/usr/share/applications"
mkdir -p "$OUTDIR/usr/share/icons/hicolor/512x512/apps"
mkdir -p "$OUTDIR/etc/xdg/autostart"

# Copy application files (dist as a subdirectory) and package.json so that
# electron resolves "main": "dist/main.js" and the renderer lives next to it.
cp -r "$ROOT/dist" "$OUTDIR/usr/share/$PKG/" || true
cp "$ROOT/package.json" "$OUTDIR/usr/share/$PKG/" || true

# Copy icon if available
if [ -f "$ROOT/src/assets/twistum-logo.png" ]; then
	cp "$ROOT/src/assets/twistum-logo.png" "$OUTDIR/usr/share/icons/hicolor/512x512/apps/twistum-logo.png"
fi

# Desktop entry
cat > "$OUTDIR/usr/share/applications/twistumsetup.desktop" <<'EOF'
[Desktop Entry]
Name=Twistum Setup
Comment=System setup and package installer
Exec=/usr/bin/twistumsetup
Icon=twistum-logo
Terminal=false
Type=Application
Categories=System;Settings;
EOF

# Simple launcher (calls electron with the app folder). Unquoted heredoc
# so $PKG expands to the real package name.
cat > "$OUTDIR/usr/bin/$PKG" <<EOF
#!/usr/bin/env bash
exec electron "/usr/share/$PKG"
EOF
chmod +x "$OUTDIR/usr/bin/$PKG"

# Auto-start the wizard on first login: the app exits immediately once the
# setup marker (/var/lib/twistum/setup-complete or the per-user marker) exists,
# so completed systems never see the window again.
cat > "$OUTDIR/etc/xdg/autostart/twistumsetup.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Name=Twistum Setup
Comment=Complete the initial system setup
Exec=/usr/bin/twistumsetup
Icon=twistum-logo
Terminal=false
X-GNOME-Autostart-enabled=true
EOF

# Postinst script: update icon cache (best-effort)
cat > "$OUTDIR/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
	gtk-update-icon-cache -f /usr/share/icons/hicolor || true
fi
exit 0
EOF
chmod 755 "$OUTDIR/DEBIAN/postinst"

# Prerm script: no-op placeholder
cat > "$OUTDIR/DEBIAN/prerm" <<'EOF'
#!/bin/sh
set -e
exit 0
EOF
chmod 755 "$OUTDIR/DEBIAN/prerm"

# Control file
cat > "$OUTDIR/DEBIAN/control" <<EOF
Package: $PKG
Version: $VER
Section: utils
Priority: optional
Architecture: amd64
Depends: bash, electron
Maintainer: Twistum <noreply@example.com>
Description: Twistum Setup - installer skeleton package
EOF

chmod 755 "$OUTDIR/DEBIAN"
dpkg-deb --build "$OUTDIR" "${PKG}_${VER}_amd64.deb"
echo "Built ${PKG}_${VER}_amd64.deb"
