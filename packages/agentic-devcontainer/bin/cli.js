#!/usr/bin/env node
// agentic-devcontainer: scaffold, build and run the Mosgarage agentic coding
// workspace. Zero runtime dependencies so `npx @mosgarage/agentic-devcontainer`
// works everywhere Node 18+ is installed.

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE_ROOT = resolve(HERE, "..");
const TEMPLATES = join(PACKAGE_ROOT, "templates");
const pkg = JSON.parse(
  readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"),
);
const IMAGE =
  process.env.AGENTIC_DEVCONTAINER_IMAGE ??
  "ghcr.io/mosgarage/agentic-devcontainer:latest";

const COMPOSE_FILE = ".devcontainer/docker-compose.yml";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: false,
    ...options,
  });
  if (result.error) {
    console.error(`error: could not run ${command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function has(command, args = ["--version"]) {
  const result = spawnSync(command, args, { stdio: "ignore", shell: false });
  return !result.error && result.status === 0;
}

function copyTree(src, dest, force, kept) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const from = join(src, entry);
    const to = join(dest, entry);
    if (statSync(from).isDirectory()) {
      copyTree(from, to, force, kept);
      continue;
    }
    if (existsSync(to) && !force) {
      kept.push(to);
      continue;
    }
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
  }
}

function parseArgs(argv) {
  const flags = new Set();
  const values = new Map();
  const positional = [];
  for (const arg of argv) {
    if (arg.startsWith("--")) {
      const [key, ...rest] = arg.slice(2).split("=");
      if (rest.length > 0) values.set(key, rest.join("="));
      else flags.add(key);
    } else {
      positional.push(arg);
    }
  }
  return { flags, values, positional };
}

function cmdInit({ flags, positional }) {
  const target = resolve(positional[0] ?? ".");
  const force = flags.has("force");
  const kept = [];

  copyTree(join(TEMPLATES, "devcontainer"), join(target, ".devcontainer"), force, kept);

  const devcontainerDir = join(target, ".devcontainer");
  const envExample = join(devcontainerDir, "env.example");
  if (existsSync(envExample) && !existsSync(join(devcontainerDir, ".env"))) {
    cpSync(envExample, join(devcontainerDir, ".env"));
  }

  for (const [src, dest] of [
    [join(TEMPLATES, "mcp.json"), join(target, ".mcp.json")],
    [join(TEMPLATES, "Makefile"), join(target, "Makefile")],
  ]) {
    if (!existsSync(dest) || force) {
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(src, dest);
    } else {
      kept.push(dest);
    }
  }

  const created = existsSync(join(devcontainerDir, "devcontainer.json"));
  console.log(created
    ? `Scaffolded agentic devcontainer in ${devcontainerDir}`
    : "Scaffold finished, but devcontainer.json is missing; check the package files.");

  if (kept.length > 0) {
    console.log(`Kept ${kept.length} existing file(s). Use --force to overwrite.`);
  }

  console.log(`
Next steps:
  1. Review .devcontainer/.env and set project-specific values.
  2. Open the folder in VS Code and run "Dev Containers: Reopen in Container".
  3. Or start it headless:  npx @mosgarage/agentic-devcontainer up
  4. Check container health: npx @mosgarage/agentic-devcontainer doctor`);
  return 0;
}

function requireComposeFile() {
  if (!existsSync(COMPOSE_FILE)) {
    console.error(
      `error: ${COMPOSE_FILE} not found. Run "agentic-devcontainer init" first.`,
    );
    return false;
  }
  return true;
}

function cmdUp({ flags }) {
  if (!requireComposeFile()) return 1;
  const args = ["compose", "-f", COMPOSE_FILE, "up", "-d"];
  if (!flags.has("no-build")) args.push("--build");
  return run("docker", args);
}

function cmdDown() {
  if (!requireComposeFile()) return 1;
  return run("docker", ["compose", "-f", COMPOSE_FILE, "down"]);
}

function cmdLogs({ positional }) {
  if (!requireComposeFile()) return 1;
  return run("docker", [
    "compose",
    "-f",
    COMPOSE_FILE,
    "logs",
    "--tail",
    "100",
    ...positional,
  ]);
}

function cmdBuild({ values }) {
  if (!existsSync(".devcontainer/Dockerfile")) {
    console.error("error: .devcontainer/Dockerfile not found. Run \"agentic-devcontainer init\" first.");
    return 1;
  }
  const tag = values.get("tag") ?? IMAGE;
  const args = [
    "buildx",
    "build",
    "--load",
    "--file",
    ".devcontainer/Dockerfile",
    "--tag",
    tag,
  ];
  const platforms = values.get("platform");
  if (platforms) args.push("--platform", platforms);
  args.push(".devcontainer");
  return run("docker", args);
}

function cmdDoctor({ positional }) {
  const target = resolve(positional[0] ?? ".");
  const compose = join(target, COMPOSE_FILE);
  const devcontainer = join(target, ".devcontainer/devcontainer.json");
  const env = join(target, ".devcontainer/.env");

  const checks = [
    ["node >= 18.18", process.versions.node, Number(process.versions.node.split(".")[0]) >= 18],
    ["docker CLI", "docker --version", has("docker", ["--version"])],
    ["docker compose", "docker compose version", has("docker", ["compose", "version"])],
    ["devcontainer.json", devcontainer, existsSync(devcontainer)],
    ["compose file", compose, existsSync(compose)],
    ["local .env", env, existsSync(env)],
  ];

  let failed = false;
  console.log(`agentic-devcontainer ${pkg.version}`);
  for (const [label, detail, ok] of checks) {
    if (!ok) failed = true;
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : ` (${detail})`}`);
  }

  if (failed) {
    console.log(`
Fix the failing checks above. Docker Desktop or Docker Engine with the compose
plugin is required to run the container; VS Code with Dev Containers is required
to attach the IDE.`);
    return 1;
  }
  console.log("\nAll checks passed. Start the stack with \"agentic-devcontainer up\".");
  return 0;
}

function cmdDotnetMcp({ positional, flags }) {
  const target = resolve(positional[0] ?? ".");
  const destination = join(target, "tools", "dotnet-mcp");
  const kept = [];

  copyTree(join(TEMPLATES, "dotnet-mcp"), destination, flags.has("force"), kept);

  const mcpPath = join(target, ".mcp.json");
  let config = { mcpServers: {} };
  if (existsSync(mcpPath)) {
    try {
      config = JSON.parse(readFileSync(mcpPath, "utf8"));
    } catch (error) {
      console.error(`error: ${mcpPath} is not valid JSON: ${error.message}`);
      return 1;
    }
  }
  config.mcpServers = config.mcpServers ?? {};
  config.mcpServers["dotnet-workspace"] = {
    type: "stdio",
    command: "dotnet",
    args: ["run", "--project", "tools/dotnet-mcp", "--verbosity", "quiet"],
    env: {},
  };
  writeFileSync(mcpPath, `${JSON.stringify(config, null, 2)}\n`);

  console.log(`Added the .NET MCP server to ${destination}`);
  console.log(`Registered "dotnet-workspace" in ${mcpPath}`);
  if (kept.length > 0) {
    console.log(`Kept ${kept.length} existing file(s). Use --force to overwrite.`);
  }
  console.log(`
Build it with:  dotnet build ${join("tools", "dotnet-mcp")}`);
  return 0;
}

function cmdImage() {
  console.log(IMAGE);
  return 0;
}

function usage() {
  console.log(`agentic-devcontainer ${pkg.version}

Usage:
  agentic-devcontainer init [dir] [--force]   Scaffold .devcontainer into dir (default: .)
  agentic-devcontainer up [--no-build]        Start workspace, postgres, valkey, adminer
  agentic-devcontainer down                   Stop the stack (keeps volumes)
  agentic-devcontainer logs [service]         Tail container logs
  agentic-devcontainer build [--tag t]        Build the workspace image
                              [--platform p]
  agentic-devcontainer doctor [dir]           Check prerequisites
  agentic-devcontainer dotnet-mcp [dir]       Scaffold a .NET MCP server and register it
  agentic-devcontainer image                  Print the default image reference
  agentic-devcontainer version                Print the version

Environment:
  AGENTIC_DEVCONTAINER_IMAGE   Override the image used by build/up

Docs: https://github.com/mosgarage/agentic-devcontainer`);
  return 0;
}

const [command = "help", ...argv] = process.argv.slice(2);
const parsed = parseArgs(argv);

let exitCode;
switch (command) {
  case "init":
    exitCode = cmdInit(parsed);
    break;
  case "up":
    exitCode = cmdUp(parsed);
    break;
  case "down":
    exitCode = cmdDown(parsed);
    break;
  case "logs":
    exitCode = cmdLogs(parsed);
    break;
  case "build":
    exitCode = cmdBuild(parsed);
    break;
  case "doctor":
    exitCode = cmdDoctor(parsed);
    break;
  case "dotnet-mcp":
    exitCode = cmdDotnetMcp(parsed);
    break;
  case "image":
    exitCode = cmdImage(parsed);
    break;
  case "version":
  case "--version":
    console.log(pkg.version);
    exitCode = 0;
    break;
  case "help":
  case "--help":
    exitCode = usage();
    break;
  default:
    console.error(`error: unknown command "${command}"\n`);
    usage();
    exitCode = 1;
}

process.exitCode = exitCode;
