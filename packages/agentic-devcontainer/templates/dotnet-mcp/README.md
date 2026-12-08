# Dotnet workspace MCP server

A minimal stdio MCP server that gives agents first-class access to the
workspace: SDK info, project discovery and a bounded `dotnet build`.

```bash
dotnet run --project tools/dotnet-mcp
```

Register it with an MCP client (`.mcp.json` in the project root):

```json
{
  "mcpServers": {
    "dotnet-workspace": {
      "type": "stdio",
      "command": "dotnet",
      "args": ["run", "--project", "tools/dotnet-mcp", "--verbosity", "quiet"]
    }
  }
}
```

## Tools

| Tool | Purpose |
| --- | --- |
| `WorkspaceInfo` | Workspace root, .NET SDK version, git branch |
| `ListProjects` | `.csproj` files up to three levels deep (skips `bin`/`obj`) |
| `Build` | `dotnet build` a workspace-relative project, 5 minute timeout |

`MCP_WORKSPACE_ROOT` overrides the workspace root (defaults to the current
directory). `Build` rejects absolute paths and `..` traversal.

This is a sample: add domain tools next to `Tools/WorkspaceTools.cs`. Keep
logging on stderr; stdout is the MCP transport.
