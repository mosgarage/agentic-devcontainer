using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using ModelContextProtocol.Server;

namespace AgenticWorkspaceMcp.Tools;

[McpServerToolType]
public sealed class WorkspaceTools
{
    private static readonly string WorkspaceRoot =
        Environment.GetEnvironmentVariable("MCP_WORKSPACE_ROOT") ?? Directory.GetCurrentDirectory();

    [McpServerTool, Description("Return the workspace root, .NET SDK version and git branch.")]
    public static string WorkspaceInfo()
    {
        var info = new StringBuilder();
        info.AppendLine($"workspace: {WorkspaceRoot}");
        info.AppendLine($"dotnet: {RunProcess("dotnet", ["--version"], 30_000).Output.Trim()}");

        var branch = RunProcess("git", ["rev-parse", "--abbrev-ref", "HEAD"], 10_000);
        info.AppendLine($"git branch: {(branch.ExitCode == 0 ? branch.Output.Trim() : "not a git repository")}");
        return info.ToString().TrimEnd();
    }

    [McpServerTool, Description("List .NET projects under the workspace (up to three levels deep).")]
    public static string ListProjects()
    {
        if (!Directory.Exists(WorkspaceRoot))
        {
            return $"Workspace root does not exist: {WorkspaceRoot}";
        }

        var projects = Directory.EnumerateFiles(WorkspaceRoot, "*.csproj", SearchOption.AllDirectories)
            .Where(path => RelativeDepth(path) <= 3)
            .Where(path => !path.Contains($"{Path.DirectorySeparatorChar}bin{Path.DirectorySeparatorChar}")
                        && !path.Contains($"{Path.DirectorySeparatorChar}obj{Path.DirectorySeparatorChar}"))
            .OrderBy(path => path)
            .Select(path => Path.GetRelativePath(WorkspaceRoot, path))
            .ToList();

        return projects.Count == 0
            ? "No .csproj files found in the first three levels of the workspace."
            : string.Join(Environment.NewLine, projects);
    }

    [McpServerTool, Description("Build a .NET project or solution inside the workspace and return the compiler output.")]
    public static string Build(
        [Description("Path to a .csproj or .sln, relative to the workspace root. Defaults to the solution or project at the workspace root.")]
        string? projectPath = null,
        [Description("Build configuration. Defaults to Debug.")]
        string configuration = "Debug")
    {
        var target = projectPath ?? FindDefaultProject();
        if (target is null)
        {
            return "No .csproj or .sln found to build.";
        }

        if (Path.IsPathRooted(target) || target.Contains("..", StringComparison.Ordinal))
        {
            return "projectPath must be relative to the workspace root.";
        }

        var result = RunProcess(
            "dotnet",
            ["build", target, "--configuration", configuration, "--nologo"],
            300_000);

        return $"exit code: {result.ExitCode}\n{result.Output}";
    }

    private static string? FindDefaultProject()
    {
        var candidates = new[] { "*.sln", "*.slnx", "*.csproj" };
        foreach (var pattern in candidates)
        {
            var match = Directory.EnumerateFiles(WorkspaceRoot, pattern, SearchOption.TopDirectoryOnly)
                .FirstOrDefault();
            if (match is not null)
            {
                return Path.GetRelativePath(WorkspaceRoot, match);
            }
        }

        return null;
    }

    private static int RelativeDepth(string path)
    {
        var relative = Path.GetRelativePath(WorkspaceRoot, path);
        return relative.Count(c => c == Path.DirectorySeparatorChar);
    }

    private static (int ExitCode, string Output) RunProcess(
        string fileName,
        IReadOnlyList<string> arguments,
        int timeoutMs)
    {
        var startInfo = new ProcessStartInfo(fileName)
        {
            WorkingDirectory = WorkspaceRoot,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };

        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }

        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException($"Could not start {fileName}.");

        var stdout = process.StandardOutput.ReadToEndAsync();
        var stderr = process.StandardError.ReadToEndAsync();

        if (!process.WaitForExit(timeoutMs))
        {
            try
            {
                process.Kill(entireProcessTree: true);
            }
            catch (InvalidOperationException)
            {
                // Process already exited.
            }

            return (-1, $"{fileName} timed out after {timeoutMs} ms.");
        }

        Task.WaitAll([stdout, stderr]);
        return (process.ExitCode, $"{stdout.Result}{stderr.Result}");
    }
}
