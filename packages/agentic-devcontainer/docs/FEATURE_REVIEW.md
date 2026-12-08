# Review: `.devcontainer` and the agentic roadmap

Audit of the original `.devcontainer/` folder, what this package fixed, and
what to build next. Written against the checkout on 2026-12-08.

## Findings in the original `.devcontainer`

### P0 - broken or missing behavior

1. **Every script under `.devcontainer/scripts/` is a zero-byte file.**
   `post-create.sh` is the `postCreateCommand` for the whole container, so no
   setup ever ran. `install-code-insiders.sh` is the `postStartCommand` and
   `postAttachCommand`, so the web IDE never started. The other empty files
   (`publish.yml`, `nginx.conf`, `*.ps1`, dashboards) are dead weight.
2. **`Dockerfile.code-server` cannot build.** It copies `supervisord.conf` and
   `scripts/entrypoint.sh`, neither of which exists in the tree.
3. **`build.yml` cannot build.** It sets `context: ./workspace` and
   `file: ./workspace/Dockerfile.code-server`; there is no `./workspace`
   directory in the repository.
4. **No `.env.example`.** Compose reads `.devcontainer/.env`; the real `.env`
   exists and is not covered by `.gitignore`, so secrets are one `git add .`
   away from being committed.
5. **Two competing images.** The root `Dockerfile` builds
   `mosgarage/docker` with a different base, user and toolchain than
   `.devcontainer/Dockerfile`. Root `devcontainer.json` points at it while
   `.devcontainer/devcontainer.json` builds another stack, so it is unclear
   which one is authoritative.

### P1 - correctness and build quality

6. **Duplicated PostgreSQL client install.** A stray `RUN` after the PGDG
   keyring step installs `postgresql-client` again, and the next layer installs
   `postgresql-client-18`. Two apt passes, one package.
7. **The image owns no language toolchain** by design ("everything is features"),
   so the standalone image cannot build or test a .NET project without the
   devcontainer feature being applied. That breaks the `docker compose up`
   path and any headless/CI use.
8. **No healthcheck** on the workspace service and no readiness probe, so
   `adminer`/app containers start against a workspace that may not be ready.
9. **Unpinned `latest` everywhere** (base image, Adminer, NodeSource). Builds
   are not reproducible and silent upstream breaks are likely.
10. **No CI for this stack.** `build-push.yaml` at the repo root builds a
    different image from the repo root context.

## What this package changes

- A single, buildable image (`templates/devcontainer/Dockerfile`) from the
  `ghcr.io/mosgaragedev/vscode-devcontainer-base` base, with:
  - one merged apt layer (no duplicate PostgreSQL client),
  - .NET 10 SDK plus EF/script/outdated/scaffolding tools,
  - Docker CLI + buildx + compose instead of a full engine install,
  - agent CLIs pinned to npm packages installed at build time,
  - a `vscode` user matching `remoteUser`.
- A working `post-create.sh` and `start-code-server.sh`.
- `.env.example` plus `.gitignore` guidance; `init` copies it to `.env` and
  never overwrites an existing one.
- Compose uses the published image by default while keeping `build`, so attach
  is fast and `up --build` still works.
- The npm CLI plus GHCR/Docker Hub and npm publish workflows.
- Dropped the `dotnet` devcontainer feature: the SDK is in the image, so it is
  installed once instead of twice. If you swap the image, add the feature back.
- Shipped a C# stdio MCP server sample (`templates/dotnet-mcp/`) and the
  `dotnet-mcp` CLI command that scaffolds it into `tools/dotnet-mcp` and
  registers it in `.mcp.json`.
- Added an opt-in Aspire dashboard compose profile (`--profile aspire`).

## Suggested next features

### .NET depth

- **Domain MCP tools**: the shipped sample exposes workspace info, project
  discovery and `dotnet build`. Next step is generating project-specific tools
  (database queries, domain services) from a template parameter.
- **Aspire workload on demand**: `DOTNET_ADD_ASPIRE_WORKLOAD=1` and the
  `aspire` compose profile are in place; next is wiring an AppHost project to
  the dashboard's OTLP endpoint automatically.
- **NuGet offline cache**: mount `~/.nuget/packages` as a named volume and add
  a `NuGet.config` template for private feeds (Azure Artifacts/GitHub
  Packages). Restores are the slowest part of a cold .NET container.
- **.NET diagnostics bundle**: `dotnet-counters`, `dotnet-trace`, `dotnet-dump`
  as global tools, so agents can profile a running app during a debugging loop.
- **Solution bootstrap**: `post-create.sh` could run `dotnet restore` when a
  `.sln`/`.slnx` is present, making the first agent turn productive.

### Agentic workflow

- **One MCP source of truth**: keep `.mcp.json` (Claude Code), the VS Code MCP
  settings and Copilot config in sync from a single file. Today each IDE reads
  a different path.
- **Skills and instructions sync**: ship `.claude/skills/`, `.github/skills/`
  and `AGENTS.md` in the scaffold, not just the container, so a fresh clone
  gives agents the same conventions.
- **Secrets broker**: replace plain `.env` with 1Password CLI/Infisical/Doppler
  injection at container start; agents never see long-lived keys in files.
- **Agent audit log**: wrap the CLIs with a shell `PROMPT_COMMAND` or an
  OpenTelemetry sidecar that records commands and durations into a local
  SQLite/OTLP store. Turns "what did the agent do" into a query.
- **Network sandbox profile**: a compose override that blocks outbound traffic
  except to the model endpoints, for untrusted agent runs.
- **Warm snapshot**: pre-build the image and seed the pnpm/nuget/cargo caches
  in CI, then publish dated tags so a new container starts near-instant.

### Packaging and operations

- **Devcontainer Feature wrapper**: publish a `ghcr.io/mosgarage/.../agentic`
  feature so teams can add the toolchain to an existing devcontainer with four
  lines instead of replacing their image.
- **Image presets** via build args: `slim` (no DBs, no code-server),
  `dotnet` (SDK + Aspire), `polyglot` (current). Keeps the default image from
  carrying tools a given project never uses.
- **Digest pinning and scheduled rebuilds**: a weekly workflow that rebuilds
  from the base image digest and opens a PR with the new digest, so CVEs get
  patched without surprise major upgrades.
- **SBOM + signing**: `provenance: mode=max` and `sbom: true` are already in
  the image workflow; add `cosign sign` and attach the SBOM to the release.
- **Offline mode**: `--offline` flag that uses only cached base layers and
  mounts pre-seeded package caches, for air-gapped or airplane work.
- **Healthchecks and `doctor --fix`**: verify postgres/valkey readiness and
  repair missing scaffold files instead of only reporting them.
- **Volume backup/restore**: `pg_dump`/`pg_restore` helpers for the
  `postgres-data` volume; agents do delete data during experiments.

### Testing

The package has no automated test yet. The highest-value one is a smoke test in
CI: build the image, then run
`dotnet --info && dotnet-ef --version && code-server --version && claude --version`
inside it. That catches every layer failure this audit found, and it is cheap
compared to the multi-arch push.
