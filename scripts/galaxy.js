"use strict";
// The commands behind /probelight:open and /probelight:manage.
//   node galaxy.js <data folder> open [folder ...] | status | pause | resume | clear | stop
const fs = require("fs"), http = require("http"), path = require("path"), { spawn } = require("child_process");
const { NAME, VERSION, dataDir, files, readJson, checkFolder } = require("./lib.js");

const [dirArg, command = "open", ...rest] = process.argv.slice(2);
const DIR = dataDir(dirArg), F = files(DIR), wait = ms => new Promise(r => setTimeout(r, ms));

function health(port) {
  return new Promise(done => {
    const req = http.get({ host: "127.0.0.1", port, path: "/health", timeout: 1500 }, res => {
      let body = ""; res.on("data", d => body += d); res.on("end", () => { try { const h = JSON.parse(body); done(h.app === NAME ? h : null); } catch { done(null); } });
    });
    req.on("error", () => done(null)); req.on("timeout", () => { req.destroy(); done(null); });
  });
}
// The running server, only if it really is ours: the program number comes from its own answer.
async function running() { const s = readJson(F.server, null), h = s && await health(s.port); return h && h.pid === s.pid ? { ...h, port: s.port } : null; }
async function stop() {
  const s = await running(); if (!s) return false;
  process.kill(s.pid); for (let i = 0; i < 20 && await health(s.port); i++) await wait(100);
  return true;
}
function openBrowser(url) {
  if (process.env.PROBELIGHT_NO_BROWSER) return;
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  const p = spawn(cmd, args, { stdio: "ignore", detached: true }); p.on("error", () => {}); p.unref();
}

async function open() {
  if (rest.length) {
    const checked = rest.map(checkFolder), bad = checked.filter(c => c.error);
    if (bad.length) { console.log("PROBLEM: " + bad.map(b => b.error).join("; ")); process.exitCode = 1; return; }
    const folders = [...new Set(checked.map(c => c.path))];
    fs.writeFileSync(F.config, JSON.stringify({ folders }, null, 2));
  }
  const folders = readJson(F.config, { folders: [] }).folders || [];
  if (!folders.length) { console.log("NEEDS_FOLDERS"); return; }
  let s = await running();
  if (s && s.version !== VERSION) { await stop(); s = null; } // left over from before an update
  if (!s) {
    spawn(process.execPath, [path.join(__dirname, "server.js"), DIR], { stdio: "ignore", detached: true, windowsHide: true, cwd: DIR }).unref();
    for (let i = 0; i < 50 && !s; i++) { await wait(100); s = await running(); }
  }
  if (!s) { console.log("PROBLEM: the local server did not start"); process.exitCode = 1; return; }
  const url = `http://127.0.0.1:${s.port}/`; openBrowser(url);
  console.log(`OPEN: ${url}\nFOLDERS: ${folders.join(", ")}` + (fs.existsSync(F.paused) ? "\nLOGGING: paused" : ""));
}

const COMMANDS = {
  open,
  async status() {
    const s = await running(), folders = readJson(F.config, { folders: [] }).folders || [];
    console.log(`Page: ${s ? `http://127.0.0.1:${s.port}/` : "not running"}\nLogging: ${!folders.length ? "off, no folders chosen" : fs.existsSync(F.paused) ? "paused" : "on"}\nFolders: ${folders.join(", ") || "none"}\nData: ${DIR}`);
  },
  pause() { fs.writeFileSync(F.paused, ""); console.log("Logging is paused."); },
  resume() { fs.rmSync(F.paused, { force: true }); console.log("Logging is on again."); },
  clear() { for (const f of [F.log, F.old]) fs.rmSync(f, { force: true }); console.log("The activity log is deleted."); },
  async stop() { console.log(await stop() ? "The galaxy server is stopped." : "The galaxy server was not running."); },
};
if (!COMMANDS[command]) { console.log(`PROBLEM: unknown command. Use one of: ${Object.keys(COMMANDS).join(", ")}`); process.exitCode = 1; }
else Promise.resolve(COMMANDS[command]()).catch(e => { console.log("PROBLEM: " + e.message); process.exitCode = 1; });
