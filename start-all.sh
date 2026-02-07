#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

# Ports for each demo (avoid conflicts)
ANGULAR_PORT=4200
REACT_PORT=5173
SVELTE_PORT=5174
VUE_PORT=5175

# OSC 8 hyperlink: \033]8;;URL\033\\text\033]8;;\033\\
link() { printf '\033]8;;%s\033\\%s\033]8;;\033\\\n' "$1" "$2"; }

echo "Starting all demos..."
echo ""

# Start Angular (ng serve uses 4200 by default)
(cd Angular && npm start) &
ANGULAR_PID=$!

# Start React
(cd React && npm run dev -- --port "$REACT_PORT") &
REACT_PID=$!

# Start Svelte
(cd Svelte && npm run dev -- --port "$SVELTE_PORT") &
SVELTE_PID=$!

# Start Vue
(cd Vue && npm run dev -- --port "$VUE_PORT") &
VUE_PID=$!

# Cleanup: kill all dev servers on exit or Ctrl+C
cleanup() {
  echo ""
  echo "Stopping all servers..."
  kill $ANGULAR_PID $REACT_PID $SVELTE_PID $VUE_PID 2>/dev/null || true
  exit 0
}
trap cleanup SIGINT SIGTERM

# Give dev servers a moment to bind
sleep 4

echo ""
echo "Demos are running. Click to open:"
echo ""
link "http://localhost:$ANGULAR_PORT" "  → Angular  http://localhost:$ANGULAR_PORT"
link "http://localhost:$REACT_PORT"  "  → React   http://localhost:$REACT_PORT"
link "http://localhost:$SVELTE_PORT" "  → Svelte  http://localhost:$SVELTE_PORT"
link "http://localhost:$VUE_PORT"   "  → Vue     http://localhost:$VUE_PORT"
echo ""
echo "Press Ctrl+C to stop all servers."
echo ""

# Wait for all background jobs (script stays running until Ctrl+C)
wait
