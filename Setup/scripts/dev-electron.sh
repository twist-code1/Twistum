#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Start TypeScript in watch mode in background
if command -v npx >/dev/null 2>&1; then
  npx tsc -p tsconfig.node.json --watch &
  TSC_PID=$!
else
  echo "npx not found; please run 'npm install' first"
  exit 1
fi

# Start Vite in background
npx vite &
VITE_PID=$!

# Wait for Vite
npx wait-on http://localhost:5173

# Run Electron
npx electron .

# When electron exits, kill background processes
kill $TSC_PID $VITE_PID || true
