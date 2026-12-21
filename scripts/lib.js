"use strict";
// Shared by the hook, the server and the /open command. Node standard library only, no network.
const fs = require("fs"), os = require("os"), path = require("path");

const NAME = "probelight";
const VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, "..", ".claude-plugin", "plugin.json"), "utf8")).version;
const MAX_FILES = 8000; // keeps the page smooth
const SKIP_DIRS = new Set([".git", "__pycache__", "node_modules", ".venv", "venv", ".idea", ".vscode", ".vs", ".next", ".nuxt", ".gradle", "dist", "coverage"]);
const SKIP_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

// Everything the plugin writes goes in one folder that Claude Code keeps across updates.
function dataDir(arg) {
  const dir = arg || process.env.CLAUDE_PLUGIN_DATA;
  if (!dir) throw new Error("no data folder given");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const files = dir => ({ config: path.join(dir, "config.json"), log: path.join(dir, "events.jsonl"), old: path.join(dir, "events.old.jsonl"),
                        paused: path.join(dir, "paused"), server: path.join(dir, "server.json") });
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } }

// Paths are stored with forward slashes everywhere, so the page and the log agree on Windows too.
const slash = (p, win = process.platform === "win32") => win ? p.replace(/\\/g, "/") : p;

// The chosen folders as {label: absolute path}. Two folders with the same name become "src" and "src (2)".
function rootsFrom(folders) {
  const roots = {};
  for (const f of folders) {
    const base = slash(f).replace(/\/+$/, ""), name = base.split("/").pop() || base;
    let label = name; for (let i = 2; label in roots; i++) label = `${name} (${i})`;
    roots[label] = base;
  }
  return roots;
}

// The path written the way its chosen folder writes it, or null when it is outside all of them.
// Windows and Mac ignore upper/lower case in paths (c:\Code = C:\code).
function inRoots(p, roots, platform = process.platform) {
  if (typeof p !== "string" || !p) return null;
  const full = slash(p, platform === "win32"), fold = s => platform === "linux" ? s : s.toLowerCase();
  if (full.split("/").includes("..")) return null;
  for (const base of Object.values(roots)) {
    if (fold(full) === fold(base)) return base;
    if (fold(full).startsWith(fold(base) + "/")) return base + full.slice(base.length);
  }
  return null;
}

// Names, sizes and modified times only: no file is ever opened.
function scanRoot(root, label) {
  const found = [], todo = [""];
  while (todo.length && found.length < 60000) {
    const rel = todo.pop();
    let entries; try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) && !e.name.startsWith(".cache")) todo.push(r); continue; }
      if (SKIP_FILES.has(e.name) || /\.py[co]$/.test(e.name)) continue;
      let size = 0, mtime = 0;
      try { const st = fs.lstatSync(path.join(root, r)); size = st.size; mtime = Math.floor(st.mtimeMs / 1000); } catch {}
      found.push([`${label}/${r}`, size, mtime]);
    }
  }
  return found;
}

// Share the star budget fairly; a folder with too many files keeps its most recently changed ones.
function scan(roots, max = MAX_FILES) {
  const lists = Object.entries(roots).map(([label, root]) => scanRoot(root, label)).sort((a, b) => a.length - b.length);
  let left = max; const out = [];
  lists.forEach((list, i) => {
    const share = Math.floor(left / (lists.length - i));
    const kept = list.length > share ? list.sort((a, b) => b[2] - a[2]).slice(0, share) : list;
    left -= kept.length; out.push(...kept);
  });
  const order = Object.keys(roots);
  out.sort((a, b) => order.indexOf(a[0].split("/")[0]) - order.indexOf(b[0].split("/")[0]) || (a[0] < b[0] ? -1 : 1));
  return { roots, platform: process.platform, scanned: Math.floor(Date.now() / 1000), files: out };
}

// A folder the person typed -> a clean absolute path, or an error they can act on.
function checkFolder(input) {
  let p = String(input).trim().replace(/^["']|["']$/g, "");
  if (p === "~" || /^~[\\/]/.test(p)) p = path.join(os.homedir(), p.slice(1));
  if (!path.isAbsolute(p)) return { error: `"${input}" is not a full path` };
  try { p = fs.realpathSync.native(p); if (!fs.statSync(p).isDirectory()) return { error: `"${input}" is not a folder` }; }
  catch { return { error: `"${input}" was not found` }; }
  if (p === path.parse(p).root || p === fs.realpathSync.native(os.homedir())) return { error: `"${input}" is too broad: choose the folder that holds your code` };
  return { path: p };
}

module.exports = { NAME, VERSION, dataDir, files, readJson, slash, rootsFrom, inRoots, scan, checkFolder };
