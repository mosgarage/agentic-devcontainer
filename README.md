# agentic-devcontainer

A deployable agentic coding workspace. One npm package scaffolds the
`.devcontainer` stack, and one container image runs it headless or attaches it
to VS Code.

```bash
npx @mosgarage/agentic-devcontainer init
npx @mosgarage/agentic-devcontainer up
```

## What you get

- Ubuntu 24.04 workspace with .NET 10 SDK, Node 22, Python 3 and Rust
- .NET agent tooling: `dotnet-ef`, `dotnet-script`, `dotnet-outdated`,
  `dotnet-aspnet-codegenerator`, plus C# Dev Kit / C# extensions
- PostgreSQL 18 + pgvector, Valkey 9, Adminer
- code-server for browser access, VS Code Dev Containers for IDE access
- Claude Code, Codex, Gemini CLI, Qwen Code, freebuff, omniroute
- A C# MCP server sample (`templates/dotnet-mcp`) and an opt-in Aspire
  dashboard compose profile
- Multi-arch images (`linux/amd64`, `linux/arm64`) with SBOM and provenance

## Layout

```
packages/agentic-devcontainer/   the npm package, CLI and templates
.github/workflows/               image and npm publish pipelines
```

See [packages/agentic-devcontainer/README.md](packages/agentic-devcontainer/README.md)
for commands and configuration, and
[packages/agentic-devcontainer/docs/FEATURE_REVIEW.md](packages/agentic-devcontainer/docs/FEATURE_REVIEW.md)
for the audit and roadmap.

## Images

```
ghcr.io/mosgarage/agentic-devcontainer:latest
docker.io/mosgarage/agentic-devcontainer:latest
```

## Releases

Tag `agentic-devcontainer-vX.Y.Z` (matching the package version) to build and
push both images and publish the npm package. Repository secrets:
`NPM_TOKEN`, `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`.

## License

MIT
