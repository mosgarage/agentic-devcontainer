#!/usr/bin/env bash
# Starts code-server for browser access when the image provides it.
# Safe to run repeatedly: exits when code-server is absent or already healthy.
set -euo pipefail

if ! command -v code-server >/dev/null 2>&1; then
  exit 0
fi

port="${VSCODE_WEB_PORT:-8000}"
pid_file="/tmp/code-server.pid"
log_file="/tmp/code-server.log"

if [ -f "$pid_file" ] && kill -0 "$(cat "$pid_file")" 2>/dev/null; then
  exit 0
fi

if curl -fsS "http://127.0.0.1:${port}/healthz" >/dev/null 2>&1; then
  exit 0
fi

args=(--disable-telemetry --disable-update-check)

if [ -n "${VSCODE_WEB_TOKEN:-}" ]; then
  export PASSWORD="$VSCODE_WEB_TOKEN"
  args+=(--bind-addr "0.0.0.0:${port}")
else
  # No token: keep it on loopback so it is only reachable through VS Code's
  # port forwarding, never from the LAN.
  args+=(--bind-addr "127.0.0.1:${port}" --auth none)
fi

nohup code-server "${args[@]}" >"$log_file" 2>&1 &
echo $! >"$pid_file"
printf '[code-server] started on port %s (log: %s)\n' "$port" "$log_file"
