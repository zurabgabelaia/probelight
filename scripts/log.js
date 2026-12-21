"use strict";
// Claude Code hook: adds one line per event to events.jsonl in the plugin's data folder.
//
// Names only: time, event, session id, subagent id and type, working folder, tool name, where the chat runs,
// the file or folder a tool points at, a short label, and pass/fail for test runs.
// Never file contents, command output, command arguments, search text or prompts.
//
// Logs nothing until folders are chosen with /probelight:open, nothing outside those folders, and nothing
// while paused. Always exits 0 and prints nothing, so it can never block or change what Claude does.
const fs = require("fs"), { dataDir, files, readJson, rootsFrom, inRoots } = require("./lib.js");

const MAX_BYTES = 5 * 1024 * 1024; // then it rolls over to events.old.jsonl
const EVENTS = { PreToolUse: "tool", PostToolUse: "result", PostToolUseFailure: "result", SessionStart: "start", SubagentStart: "start",
                 Stop: "stop", SessionEnd: "stop", SubagentStop: "stop" };
const SOURCES = { "claude-vscode": "vscode", "claude-desktop": "desktop", cli: "cli", "sdk-cli": "cli" };
const TESTS = [[/\bpytest\b/, "pytest"], [/\bunittest\b/, "unittest"], [/\b(npm|yarn|pnpm|bun)\s+(run\s+)?test\b/, "npm test"], [/\bnode\s+--test\b/, "node test"],
               [/\b(jest|vitest)\b/, "js tests"], [/\bcargo\s+test\b/, "cargo test"], [/\bgo\s+test\b/, "go test"], [/\bdotnet\s+test\b/, "dotnet test"]];
// Only these programs show their second word ("git status"). For others it could be anything, even a secret.
const SUBCOMMANDS = new Set(["git", "gh", "npm", "pnpm", "yarn", "bun", "cargo", "go", "docker", "dotnet", "pip", "uv", "brew", "make", "kubectl", "terraform"]);

function commandLabel(cmd) {
  for (const [rx, kind] of TESTS) if (rx.test(cmd)) return { label: `tests: ${kind}`, test: true };
  const parts = cmd.split(/&&|\|\||;|\||\n/).map(p => p.trim().split(/\s+/).filter(Boolean));
  const first = parts.find(p => p.length && !["cd", "export", "source", ".", "set", "Set-Location"].includes(p[0])) || [];
  if (!first.length || first[0].includes("=")) return { label: "shell", test: false };
  const prog = first[0].split(/[\\/]/).pop().replace(/\.exe$/i, "");
  if (!/^[A-Za-z][A-Za-z0-9_.-]{0,30}$/.test(prog)) return { label: "shell", test: false };
  const sub = SUBCOMMANDS.has(prog) && /^[a-z][a-z-]{0,20}$/.test(first[1] || "") ? ` ${first[1]}` : "";
  return { label: prog + sub, test: false };
}

function eventFrom(data, roots, env = process.env, platform = process.platform) {
  const hook = data.hook_event_name, event = EVENTS[hook]; if (!event) return null;
  let tool = data.tool_name || ""; const inp = data.tool_input || {};
  const cwd = inRoots(data.cwd, roots, platform);
  const out = { ts: Date.now() / 1000, event, session: data.session_id || "" };
  if (data.agent_id) { out.agent = data.agent_id; out.agent_type = data.agent_type || "subagent"; }
  if (cwd) out.cwd = cwd;
  const src = SOURCES[env.CLAUDE_CODE_ENTRYPOINT]; if (src) out.src = src;
  if (event === "tool" || event === "result") {
    const shell = tool === "Bash" || tool === "PowerShell";
    if (event === "result" && !shell) return null;
    const p = inRoots(inp.file_path || inp.notebook_path || (["Grep", "Glob", "LS"].includes(tool) ? inp.path : null), roots, platform);
    if (!cwd && !p) return null;
    out.tool = shell ? "Bash" : tool; // the page draws every shell the same way
    if (p) out.path = p;
    if (shell) {
      const { label, test } = commandLabel(String(inp.command || "")); out.label = label;
      if (event === "result") {
        if (!test) return null; // results only matter for test runs
        const r = data.tool_response && typeof data.tool_response === "object" ? data.tool_response : {}, code = r.exit_code ?? r.exitCode ?? 0;
        out.ok = hook === "PostToolUse" && !r.is_error && !r.interrupted && code === 0;
      }
    } else if (tool === "Agent" || tool === "Task") out.label = String(inp.subagent_type || "subagent").slice(0, 40);
    else if (tool === "Grep" || tool === "Glob") out.label = "search";
  } else if (!cwd) return null;
  return out;
}

function main() {
  const f = files(dataDir()), config = readJson(f.config, null);
  if (!config || !config.folders || !config.folders.length || fs.existsSync(f.paused)) return;
  const out = eventFrom(JSON.parse(fs.readFileSync(0, "utf8")), rootsFrom(config.folders)); if (!out) return;
  try { if (fs.statSync(f.log).size > MAX_BYTES) fs.renameSync(f.log, f.old); } catch {}
  fs.appendFileSync(f.log, JSON.stringify(out) + "\n");
}

if (require.main === module) { try { main(); } catch {} process.exitCode = 0; }
module.exports = { commandLabel, eventFrom };
