#!/usr/bin/env bash
# Runs once after the container is created (devcontainer postCreateCommand).
# Keep it idempotent and fast: it runs on every fresh container.
set -euo pipefail

log() { printf '[post-create] %s\n' "$*"; }

workspace="${containerWorkspaceFolder:-$(pwd)}"
mkdir -p "$workspace"

# Git: the bind-mounted workspace is owned by the host user.
git config --global --add safe.directory "$workspace" >/dev/null 2>&1 || true
if [ -n "${GIT_AUTHOR_NAME:-}" ]; then
  git config --global user.name "$GIT_AUTHOR_NAME"
fi
if [ -n "${GIT_AUTHOR_EMAIL:-}" ]; then
  git config --global user.email "$GIT_AUTHOR_EMAIL"
fi

# .NET: the image ships the SDK and the tools on /usr/local/dotnet-tools.
if command -v dotnet >/dev/null 2>&1; then
  log "dotnet $(dotnet --version) at $(command -v dotnet)"
  for tool in dotnet-ef dotnet-script dotnet-outdated dotnet-aspnet-codegenerator; do
    if command -v "$tool" >/dev/null 2>&1; then
      continue
    fi
    case "$tool" in
      dotnet-outdated) package="dotnet-outdated-tool" ;;
      *) package="$tool" ;;
    esac
    log "installing $package"
    dotnet tool install --global "$package"
  done
  if [ "${DOTNET_ADD_ASPIRE_WORKLOAD:-0}" = "1" ]; then
    log "installing the Aspire workload"
    dotnet workload install aspire
  fi
else
  log "dotnet not found on PATH; skipping .NET tool setup"
fi

# Node: pnpm is the default package manager for the JS workspace.
if command -v pnpm >/dev/null 2>&1; then
  log "pnpm $(pnpm --version)"
fi

# AI CLIs: report what is available. Missing ones are installed by the image,
# so a miss here usually means a custom image was supplied.
for cli in claude codex gemini qwen freebuff omniroute; do
  if command -v "$cli" >/dev/null 2>&1; then
    log "found $cli"
  else
    log "missing $cli (image may not be the agentic-devcontainer image)"
  fi
done

log "done"
