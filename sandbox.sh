#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SANDBOX_DIR="/tmp/ailu-sandbox"
KEEP=0

for arg in "$@"; do
  case "$arg" in
    --keep) KEEP=1 ;;
    -h|--help)
      echo "Usage: ./sandbox.sh [--keep]"
      echo "  (default)  Wipe /tmp/ailu-sandbox and launch Ailu as a fresh first-run install"
      echo "  --keep     Relaunch using the existing /tmp/ailu-sandbox state (test restarts)"
      exit 0
      ;;
  esac
done

if [ "$KEEP" -eq 0 ]; then
  rm -rf "$SANDBOX_DIR"
fi
mkdir -p "$SANDBOX_DIR/.config" "$SANDBOX_DIR/.cache" "$SANDBOX_DIR/data" "$SANDBOX_DIR/userData"

ORIG_HOME="$HOME"
export XAUTHORITY="${XAUTHORITY:-$ORIG_HOME/.Xauthority}"
export HOME="$SANDBOX_DIR"
export XDG_CONFIG_HOME="$SANDBOX_DIR/.config"
export XDG_CACHE_HOME="$SANDBOX_DIR/.cache"
export AILU_DATA_DIR="$SANDBOX_DIR/data"

echo "Launching sandboxed Ailu in $SANDBOX_DIR (your real account is untouched)..."
exec "$ROOT/node_modules/electron/dist/electron" "$ROOT" --user-data-dir="$SANDBOX_DIR/userData"
