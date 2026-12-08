# @mosgarage/agentic-devcontainer

A deployable agentic coding workspace. One npm package scaffolds the
`.devcontainer` stack, and one container image runs it headless or attaches it
to VS Code.

```
workspace (Ubuntu 24.04, .NET 10, Node 22, Python 3, Rust)
  + PostgreSQL 18 with pgvector
  + Valkey 9
  + Adminer
  + code-server
  + Claude Code, Codex, Gemini CLI, Qwen Code, freebuff, omniroute
```

## Quick start

```bash
# Scaffold .devcontainer/, .mcp.json and Makefile into the current project
npx @mosgarage/agentic-devcontainer init

# Start the stack (workspace + postgres + valkey + adminer)
npx @mosgarage/agentic-devcontainer up

# Check prerequisites and scaffold state
npx @mosgarage/agentic-devcontainer doctor
```

Then open the project in VS Code and run **Dev Containers: Reopen in
Container**, or attach to the running `workspace` service.

## Commands

| Command | Description |
| --- | --- |
| `init [dir] [--force]` | Scaffold `.devcontainer/`, `.mcp.json` and `Makefile` |
| `up [--no-build]` | `docker compose up -d` for the whole stack |
| `down` | Stop the stack, keep volumes |
| `logs [service]` | Tail the last 100 log lines |
| `build [--tag tag] [--platform p]` | Build the workspace image locally |
| `doctor [dir]` | Verify Docker, Compose and scaffold files |
| `dotnet-mcp [dir]` | Scaffold `tools/dotnet-mcp` and register it in `.mcp.json` |
| `image` | Print the default image reference |
| `version` | Print the package version |

Set `AGENTIC_DEVCONTAINER_IMAGE` to use a private registry or a pinned digest.

## What .NET support looks like

- .NET 10 SDK installed at `/usr/share/dotnet` (`DOTNET_ROOT` is exported).
- Global tools on `PATH` via `/usr/local/dotnet-tools`:
  `dotnet-ef`, `dotnet-script`, `dotnet-outdated`, `dotnet-aspnet-codegenerator`.
- VS Code: C# Dev Kit, C# and .NET Runtime extensions are preinstalled.
- `ASPNETCORE_URLS=http://+:3000` in the workspace service, so an ASP.NET Core
  app is reachable on the forwarded `3000` port immediately.
- `dotnet workload install aspire` is opt-in in `post-create.sh`
  (`DOTNET_ADD_ASPIRE_WORKLOAD=1`), because workloads are large and not every
  project needs Aspire.
- An Aspire dashboard is available as an opt-in compose profile:
  `docker compose -f .devcontainer/docker-compose.yml --profile aspire up`
  (dashboard on `127.0.0.1:18888`, OTLP on `127.0.0.1:18889`).
- `npx @mosgarage/agentic-devcontainer dotnet-mcp` scaffolds a stdio MCP server
  (`tools/dotnet-mcp`) that exposes workspace info, project discovery and a
  bounded `dotnet build` to any MCP client, then registers it in `.mcp.json`.

## Image

```
ghcr.io/mosgarage/agentic-devcontainer:latest
docker.io/mosgarage/agentic-devcontainer:latest
```

Built from `templates/devcontainer/Dockerfile` for `linux/amd64` and
`linux/arm64`, with SBOM and provenance attestations. Tag releases with
`agentic-devcontainer-vX.Y.Z`; the workflows publish the image and the npm
package.

## Required repository secrets

| Secret | Used by |
| --- | --- |
| `NPM_TOKEN` | npm publish workflow |
| `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` | Docker Hub push (GHCR uses `GITHUB_TOKEN`) |

## Repository layout

```
bin/cli.js                     scaffolder and runtime commands
templates/devcontainer/        Dockerfile, compose, devcontainer.json, scripts
templates/dotnet-mcp/          C# stdio MCP server sample
templates/mcp.json             MCP servers seeded into the project
templates/Makefile             make up/down/build/shell
docs/FEATURE_REVIEW.md         audit of the original .devcontainer + roadmap
```

## License

MIT
