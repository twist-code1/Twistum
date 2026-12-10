#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Start TypeScript in watch mode in background
pwd
ls -la
if command -v npx >/dev/null 2>&1; then
  npx --version
  npx tsc -p tsconfig.node.json --watch &
  TSC_PID=$!
  # Start a separate watcher to compile preload.ts as CommonJS
  npx tsc -p tsconfig.preload.json --watch &
  PRELOAD_TSC_PID=$!
  echo "Started tsc watch with PID $TSC_PID"
else
  echo "npx not found; please run 'npm install' first"
  exit 1
fi

# Start Vite in background and capture its output
VITE_LOG=$(mktemp)
cleanup() {
  kill "${TSC_PID:-}" "${PRELOAD_TSC_PID:-}" "${VITE_PID:-}" >/dev/null 2>&1 || true
  rm -f "$VITE_LOG"
}
trap cleanup EXIT

VITE_PORT=5173
npx vite --host 127.0.0.1 --port "$VITE_PORT" --clearScreen false > "$VITE_LOG" 2>&1 &
VITE_PID=$!

echo "Waiting for Vite server to start..."
VITE_DEV_SERVER_URL=''
for i in {1..30}; do
  if grep -q 'Local:' "$VITE_LOG"; then
    VITE_DEV_SERVER_URL=$(grep -o 'http://127.0.0.1:[0-9]\+' "$VITE_LOG" | head -n 1)
    break
  fi
  sleep 1
  if ! kill -0 "$VITE_PID" 2>/dev/null; then
    echo "Vite failed to start. Check $VITE_LOG"
    cat "$VITE_LOG"
    exit 1
  fi
  echo "Waiting for Vite to start... ($i)"
done

if [ -z "$VITE_DEV_SERVER_URL" ]; then
  echo "Failed to detect Vite dev server URL. Check $VITE_LOG"
  cat "$VITE_LOG"
  exit 1
fi

echo "Detected Vite dev server URL: $VITE_DEV_SERVER_URL"

echo "Waiting for dist/main.js and dist/preload.js to be emitted by TypeScript"
for i in {1..30}; do
  if [ -f "dist/main.js" ] && [ -f "dist/preload.js" ]; then
    break
  fi
  sleep 1
  if ! kill -0 "$TSC_PID" 2>/dev/null; then
    echo "TypeScript watch process exited before emitting dist files"
    exit 1
  fi
  echo "Waiting for dist files... ($i)"
done

if [ ! -f "dist/main.js" ] || [ ! -f "dist/preload.js" ]; then
  echo "Failed to find dist/main.js or dist/preload.js after TypeScript compilation."
  ls -la dist
  exit 1
fi

echo "Found dist/main.js and dist/preload.js, launching Electron"

# Run Electron
VITE_DEV_SERVER_URL="$VITE_DEV_SERVER_URL" npx electron .
