# syntax=docker/dockerfile:1.7
# =============================================================================
# Mosgarage agentic devcontainer image
# =============================================================================
#  One image for local WSL, remote VPS and CI sandboxes. It carries what the
#  agentic workflow needs out of the box:
#
#    - Ubuntu 24.04 + zsh/powerlevel10k + lazygit + modern CLI tooling
#    - Node.js + pnpm, Python tooling hooks, Rust and .NET 10 SDK
#    - .NET agent tooling: dotnet-ef, dotnet-script, dotnet-outdated,
#      dotnet-aspnet-codegenerator
#    - Docker CLI + buildx + compose (Docker-in-Docker or socket mount)
#    - code-server for browser access, alongside the VS Code devcontainer flow
#    - AI coding CLIs: Claude Code, Codex, Gemini CLI, freebuff, omniroute,
#      Qwen Code
#
#  Build:
#    docker buildx build --platform linux/amd64,linux/arm64 \
#      -t ghcr.io/mosgarage/agentic-devcontainer:latest .
# =============================================================================
FROM ghcr.io/mosgaragedev/vscode-devcontainer-base:latest

SHELL ["/bin/bash", "-o", "pipefail", "-c"]

ARG DEBIAN_FRONTEND=noninteractive
ARG NODE_VERSION=22
ARG DOTNET_CHANNEL=10.0
ARG LAZYGIT_VERSION=0.66.2
ARG ZSH_PLUGIN_DIR=/usr/local/share/zsh/plugins

LABEL org.opencontainers.image.title="agentic-devcontainer" \
      org.opencontainers.image.description="Ubuntu 24.04 agentic coding workspace with .NET 10, Node, Python, Rust, PostgreSQL 18/pgvector, Valkey, code-server and AI CLIs" \
      org.opencontainers.image.source="https://github.com/mosgarage/agentic-devcontainer" \
      org.opencontainers.image.licenses="MIT"

USER root

# -----------------------------------------------------------------------------
# 1. PostgreSQL 18 client from PGDG
# -----------------------------------------------------------------------------
# Ubuntu 24.04 ships postgresql-client 16, and pg_dump 16 refuses to dump a
# PostgreSQL 18 server. The server itself runs in docker-compose.
RUN install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
      -o /etc/apt/keyrings/pgdg.asc \
 && chmod a+r /etc/apt/keyrings/pgdg.asc \
 && echo "deb [signed-by=/etc/apt/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt noble-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list

# -----------------------------------------------------------------------------
# 2. OS packages + modern CLI tooling
# -----------------------------------------------------------------------------
# bat/fd are installed as batcat/fdfind by Debian/Ubuntu; symlink the expected
# names. git-delta is the git pager configured in ../git/gitconfig.
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
    apt-get update \
 && apt-get install -y --no-install-recommends \
      bat \
      build-essential \
      ca-certificates \
      curl \
      direnv \
      dnsutils \
      eza \
      fd-find \
      fzf \
      git-delta \
      gnupg \
      htop \
      httpie \
      iproute2 \
      jq \
      less \
      libpq-dev \
      libssl-dev \
      nano \
      ncdu \
      netcat-openbsd \
      openssh-client \
      openssl \
      pkg-config \
      postgresql-client-18 \
      procps \
      redis-tools \
      ripgrep \
      shellcheck \
      socat \
      sqlite3 \
      sudo \
      tmux \
      tree \
      unzip \
      vim \
      wget \
      xz-utils \
      zip \
      zoxide \
      zsh \
 && ln -sf /usr/bin/batcat /usr/local/bin/bat \
 && ln -sf /usr/bin/fdfind /usr/local/bin/fd \
 && ln -sf /usr/bin/delta /usr/local/bin/delta

# -----------------------------------------------------------------------------
# 3. Node.js + pnpm
# -----------------------------------------------------------------------------
RUN curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash - \
 && apt-get install -y --no-install-recommends nodejs \
 && npm install -g pnpm \
 && rm -rf /var/lib/apt/lists/*

# -----------------------------------------------------------------------------
# 4. Docker CLI + buildx + compose plugin
# -----------------------------------------------------------------------------
RUN install -m 0755 -d /etc/apt/keyrings \
 && curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
      -o /etc/apt/keyrings/docker.asc \
 && chmod a+r /etc/apt/keyrings/docker.asc \
 && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" \
      > /etc/apt/sources.list.d/docker.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends \
      docker-ce-cli \
      docker-buildx-plugin \
      docker-compose-plugin \
 && groupadd -f docker \
 && rm -rf /var/lib/apt/lists/*

# -----------------------------------------------------------------------------
# 5. lazygit (not packaged in Ubuntu 24.04) - pinned + SHA-256 verified
# -----------------------------------------------------------------------------
RUN set -eux; \
    arch="${TARGETARCH:-$(dpkg --print-architecture)}"; \
    case "$arch" in \
      amd64) asset="linux_x86_64" ;; \
      arm64) asset="linux_arm64" ;; \
      *) echo "lazygit: unsupported architecture '$arch'" >&2; exit 1 ;; \
    esac; \
    base="https://github.com/jesseduffield/lazygit/releases/download/v${LAZYGIT_VERSION}"; \
    tmp="$(mktemp -d)"; \
    curl -fsSL --retry 3 --retry-delay 2 \
      "$base/lazygit_${LAZYGIT_VERSION}_${asset}.tar.gz" -o "$tmp/lazygit.tar.gz"; \
    curl -fsSL --retry 3 --retry-delay 2 "$base/checksums.txt" -o "$tmp/checksums.txt"; \
    expected="$(awk -v f="lazygit_${LAZYGIT_VERSION}_${asset}.tar.gz" '$2 == f { print $1 }' "$tmp/checksums.txt")"; \
    test -n "$expected"; \
    echo "$expected  $tmp/lazygit.tar.gz" | sha256sum -c -; \
    tar -xzf "$tmp/lazygit.tar.gz" -C /usr/local/bin lazygit; \
    chmod 0755 /usr/local/bin/lazygit; \
    rm -rf "$tmp"; \
    lazygit --version

# -----------------------------------------------------------------------------
# 6. zsh plugins (system-wide, shared by every user)
# -----------------------------------------------------------------------------
RUN mkdir -p "$ZSH_PLUGIN_DIR" \
 && git clone --depth=1 https://github.com/zsh-users/zsh-autosuggestions \
      "$ZSH_PLUGIN_DIR/zsh-autosuggestions" \
 && git clone --depth=1 https://github.com/zsh-users/zsh-syntax-highlighting \
      "$ZSH_PLUGIN_DIR/zsh-syntax-highlighting" \
 && git clone --depth=1 https://github.com/romkatv/powerlevel10k \
      "$ZSH_PLUGIN_DIR/powerlevel10k" \
 && rm -rf "$ZSH_PLUGIN_DIR"/*/.git

# -----------------------------------------------------------------------------
# 7. .NET 10 SDK + agent tooling
# -----------------------------------------------------------------------------
# The devcontainer.json dotnet feature is intentionally omitted so the SDK is
# installed once, here. `dotnet --info` at the end fails the build early if the
# channel is wrong.
RUN curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh \
 && bash /tmp/dotnet-install.sh --channel "${DOTNET_CHANNEL}" --install-dir /usr/share/dotnet \
 && ln -sf /usr/share/dotnet/dotnet /usr/local/bin/dotnet \
 && rm -f /tmp/dotnet-install.sh \
 && dotnet --info

ENV DOTNET_ROOT=/usr/share/dotnet \
    DOTNET_CLI_TELEMETRY_OPTOUT=1 \
    DOTNET_NOLOGO=1 \
    DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1 \
    PATH="/usr/share/dotnet:/usr/local/dotnet-tools:${PATH}"

# Tools agents reach for constantly: EF migrations, C# scripts, package
# scanning, and ASP.NET scaffolding.
RUN dotnet tool install --tool-path /usr/local/dotnet-tools dotnet-ef \
 && dotnet tool install --tool-path /usr/local/dotnet-tools dotnet-script \
 && dotnet tool install --tool-path /usr/local/dotnet-tools dotnet-outdated-tool \
 && dotnet tool install --tool-path /usr/local/dotnet-tools dotnet-aspnet-codegenerator \
 && dotnet-ef --version

# -----------------------------------------------------------------------------
# 8. code-server + AI coding CLIs
# -----------------------------------------------------------------------------
RUN curl -fsSL https://code-server.dev/install.sh | sh

RUN npm install -g \
      @anthropic-ai/claude-code \
      @openai/codex \
      @google/gemini-cli \
      @qwen-code/qwen-code \
      freebuff \
      omniroute

# -----------------------------------------------------------------------------
# 9. Non-root user (matches the devcontainer remoteUser)
# -----------------------------------------------------------------------------
ARG USERNAME=vscode
RUN if ! id -u "${USERNAME}" >/dev/null 2>&1; then \
      useradd -m -s /bin/bash "${USERNAME}"; \
    fi \
 && usermod -aG sudo,docker "${USERNAME}" \
 && echo "${USERNAME} ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/${USERNAME}" \
 && chmod 0440 "/etc/sudoers.d/${USERNAME}"

# -----------------------------------------------------------------------------
# 10. File-watcher / open-file tuning
# -----------------------------------------------------------------------------
# /etc/sysctl.d is documentation only inside a container, and Docker refuses
# to set the fs.inotify.* family per container ("not in a separate kernel
# namespace"). Raise those limits on the Linux host instead. The ulimits below
# are applied by docker-compose.yml.
RUN printf '%s\n' \
      '# Documentation only inside a container: applied by docker-compose.yml.' \
      'fs.inotify.max_user_watches = 1048576' \
      'fs.inotify.max_user_instances = 8192' \
      'fs.inotify.max_queued_events = 32768' \
      > /etc/sysctl.d/99-agentic-devcontainer.conf \
 && printf '%s\n' \
      'vscode soft nofile 1048576' \
      'vscode hard nofile 1048576' \
      > /etc/security/limits.d/99-agentic-devcontainer.conf

# -----------------------------------------------------------------------------
# 11. Shell environment
# -----------------------------------------------------------------------------
RUN printf '%s\n' \
      'export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$HOME/.dotnet/tools:/usr/local/dotnet-tools:$PATH"' \
      'export PNPM_HOME="${PNPM_HOME:-$HOME/.local/share/pnpm}"' \
      'export PATH="$PNPM_HOME:$PATH"' \
      'export DOTNET_CLI_TELEMETRY_OPTOUT=1' \
      'export DOTNET_NOLOGO=1' \
      > /etc/profile.d/99-agentic-devcontainer.sh \
 && chmod 0644 /etc/profile.d/99-agentic-devcontainer.sh

ENV LANG=C.UTF-8 \
    LC_ALL=C.UTF-8 \
    DOCKER_BUILDKIT=1 \
    COMPOSE_DOCKER_CLI_BUILD=1 \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

RUN mkdir -p /workspaces/workspace \
 && chown "${USERNAME}:${USERNAME}" /workspaces/workspace

USER ${USERNAME}
WORKDIR /workspaces/workspace

EXPOSE 8080 3000
# The upstream entrypoint tries to "su -l mosgarage" and ignores the command
# when the image runs as another user. The devcontainer/CLI owns startup, so
# clear it and keep a long-running default process.
ENTRYPOINT []
CMD ["sleep", "infinity"]
