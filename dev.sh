#!/usr/bin/env bash
#
# Start the backend (FastAPI) and frontend (Next.js dev server) together.
# Ctrl+C stops both. If either one exits, the other is stopped too.
#
# Usage: ./dev.sh
# Ports: BACKEND_PORT (default 8000), FRONTEND_PORT (default 3000)
#
# Written for the bash 3.2 that ships with macOS (no `wait -n`).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT/ebirdcbc-backend"
FRONTEND_DIR="$ROOT/ebirdcbc-frontend"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"

for cmd in uv yarn; do
  if ! command -v "$cmd" >/dev/null; then
    echo "error: $cmd is not installed" >&2
    exit 1
  fi
done

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "error: $BACKEND_DIR/.env is missing (see AGENTS.md for the variables)" >&2
  exit 1
fi

echo "Syncing dependencies..."
(cd "$BACKEND_DIR" && uv sync --quiet && uv run --quiet playwright install chromium)
(cd "$FRONTEND_DIR" && yarn install --immutable >/dev/null) || {
  echo "error: yarn install failed; run it in ebirdcbc-frontend to see why" >&2
  exit 1
}

# Job control puts each background job in its own process group, so cleanup
# can stop a whole tree (uv -> fastapi -> uvicorn workers, yarn -> next).
set -m
pids=()

cleanup() {
  trap - INT TERM EXIT
  echo
  echo "Stopping..."
  for pid in ${pids[@]+"${pids[@]}"}; do
    kill -TERM -- "-$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

# start NAME DIR COMMAND...: run COMMAND in DIR with output prefixed by NAME
start() {
  local name="$1" dir="$2"
  shift 2
  (cd "$dir" && "$@" 2>&1 | awk -v prefix="[$name] " '{ print prefix $0; fflush() }') &
  pids+=("$!")
}

start backend "$BACKEND_DIR" \
  env PYTHONUNBUFFERED=1 uv run --env-file .env fastapi dev main.py --port "$BACKEND_PORT"

# The env var overrides .env.local so the frontend talks to this local backend
start frontend "$FRONTEND_DIR" \
  env NEXT_PUBLIC_SERVER_URL="http://localhost:$BACKEND_PORT" yarn dev --port "$FRONTEND_PORT"

echo "Backend:  http://localhost:$BACKEND_PORT/docs"
echo "Frontend: http://localhost:$FRONTEND_PORT"

while kill -0 "${pids[0]}" 2>/dev/null && kill -0 "${pids[1]}" 2>/dev/null; do
  sleep 1
done
echo "A server exited; shutting down the other one."
