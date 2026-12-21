"use strict";
// Local server for the galaxy page. Answers this computer only (127.0.0.1) and never connects anywhere.
//   /  the page   /galaxy-data.js  the star map   /events  new log lines, live   /history  what Claude did to one file
//   /open  (POST) show a file in its folder or open it in a text editor
// Stops by itself after 30 minutes without an open page.
const fs = require("fs"), http = require("http"), path = require("path"), { spawn } = require("child_process");
const { NAME, VERSION, dataDir, files, readJson, rootsFrom, scan } = require("./lib.js");

const DIR = dataDir(process.argv[2]), F = files(DIR), IDLE_MS = 30 * 60 * 1000;
const roots = () => rootsFrom(readJson(F.config, { folders: [] }).folders || []);
let port = 0, map = null, mapAt = 0, mapKey = "", lastSeen = Date.now();
const clients = new Set();

function starMap() { // rescan when the page is (re)loaded, at most every 5 seconds
  const r = roots(), key = JSON.stringify(r);
  if (!map || key !== mapKey || Date.now() - mapAt > 5000) { map = scan(r); mapKey = key; mapAt = Date.now(); }
  return map;
}

// "code/app/x.js" -> the real file, only when it is inside a chosen folder (links that lead out are refused)
function realFile(rel) {
  if (typeof rel !== "string" || rel.includes("\0")) return null;
  const cut = rel.indexOf("/"), base = Object.entries(roots()).find(([label]) => label === rel.slice(0, cut));
  if (cut < 1 || !base) return null;
  try {
    const root = fs.realpathSync.native(base[1]), full = fs.realpathSync.native(path.join(base[1], rel.slice(cut + 1)));
    return full.startsWith(root + path.sep) && fs.statSync(full).isFile() ? { full, logged: base[1] + rel.slice(cut) } : null;
  } catch { return null; }
}

function history(logged, limit = 25) {
  const out = [];
  for (const file of [F.old, F.log]) {
    let text; try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    for (const line of text.split("\n")) {
      let e; try { e = JSON.parse(line); } catch { continue; }
      if (e.path === logged) out.push({ ts: e.ts, tool: e.tool, session: String(e.session || "").slice(0, 8), agent: e.agent_type });
    }
  }
  return out.slice(-limit).reverse();
}

function openFile(full, how) { // always a text editor or the file manager: a file is shown, never run
  const run = (cmd, args, opts) => { const p = spawn(cmd, args, { stdio: "ignore", detached: true, ...opts }); p.on("error", () => {}); p.unref(); };
  if (process.platform === "darwin") return run("open", how === "reveal" ? ["-R", full] : ["-t", full]);
  if (process.platform === "win32") {
    if (how === "reveal") return run("explorer.exe", [`/select,"${full}"`], { windowsVerbatimArguments: true });
    return run("notepad.exe", [full]);
  }
  run("xdg-open", [path.dirname(full)]);
}

const SAFE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin", "X-Frame-Options": "DENY",
               "Content-Security-Policy": "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'" };
function send(res, code, type, body) { res.writeHead(code, { ...SAFE, "Content-Type": type }); res.end(body); }
const json = (res, code, obj) => send(res, code, "application/json", JSON.stringify(obj));

function handle(req, res) {
  // Only this page may talk to the server. The Host check stops other sites from posing as 127.0.0.1;
  // the Sec-Fetch-Site check stops them from loading the star map, and with it your file names.
  if (req.headers.host !== `127.0.0.1:${port}`) return json(res, 403, { error: "forbidden" });
  const url = new URL(req.url, `http://127.0.0.1:${port}`), site = req.headers["sec-fetch-site"];
  const page = req.method === "GET" && (url.pathname === "/" || url.pathname === "/galaxy.html");
  if (!page && site && site !== "same-origin" && site !== "none") return json(res, 403, { error: "forbidden" });
  if (url.pathname !== "/health") lastSeen = Date.now();
  if (req.method === "GET") switch (url.pathname) {
    case "/": res.writeHead(302, { ...SAFE, Location: "/galaxy.html?live" }); return res.end();
    case "/galaxy.html": return send(res, 200, "text/html; charset=utf-8", fs.readFileSync(path.join(__dirname, "..", "galaxy.html")));
    case "/galaxy-data.js": return send(res, 200, "text/javascript; charset=utf-8", `window.GALAXY = ${JSON.stringify(starMap())};\n`);
    case "/health": return json(res, 200, { app: NAME, version: VERSION, pid: process.pid });
    case "/history": { const f = realFile(url.searchParams.get("path")); return json(res, 200, { events: f ? history(f.logged) : [] }); }
    case "/events":
      res.writeHead(200, { ...SAFE, "Content-Type": "text/event-stream" }); res.write(": connected\n\n");
      clients.add(res); req.on("close", () => { clients.delete(res); lastSeen = Date.now(); }); return;
  }
  if (req.method === "POST" && url.pathname === "/open") {
    if (req.headers.origin !== `http://127.0.0.1:${port}`) return json(res, 403, { error: "forbidden" });
    let body = ""; req.on("data", d => { body += d; if (body.length > 8192) req.destroy(); });
    return req.on("end", () => {
      let q; try { q = JSON.parse(body); } catch { return json(res, 400, { error: "bad request" }); }
      const f = realFile(q && q.path); if (!f || !["edit", "reveal"].includes(q.how)) return json(res, 404, { error: "not a known file" });
      openFile(f.full, q.how); json(res, 200, { ok: true });
    });
  }
  json(res, 404, { error: "not found" });
}

// Follow the log like `tail -f`, from its current end, and pass each complete new line on.
let pos = 0, rest = Buffer.alloc(0);
try { pos = fs.statSync(F.log).size; } catch {}
function follow() {
  let fd; try { fd = fs.openSync(F.log, "r"); } catch { pos = 0; return; }
  try {
    const size = fs.fstatSync(fd).size;
    if (size < pos) { pos = 0; rest = Buffer.alloc(0); } // cleared or rolled over
    if (size === pos) return;
    const chunk = Buffer.alloc(size - pos); pos += fs.readSync(fd, chunk, 0, chunk.length, pos);
    rest = Buffer.concat([rest, chunk]);
    const end = rest.lastIndexOf(10); if (end < 0) return;
    const lines = rest.subarray(0, end).toString("utf8").split("\n"); rest = rest.subarray(end + 1);
    for (const line of lines) { try { JSON.parse(line); } catch { continue; } for (const c of clients) c.write(`data: ${line}\n\n`); }
  } finally { fs.closeSync(fd); }
}

const server = http.createServer((req, res) => { try { handle(req, res); } catch { try { json(res, 500, { error: "failed" }); } catch {} } });
const quit = () => { if ((readJson(F.server, {}) || {}).pid === process.pid) try { fs.unlinkSync(F.server); } catch {} process.exit(0); };
let tryPort = +process.env.PROBELIGHT_PORT || 8787; const lastPort = tryPort + 20;
server.on("error", e => { if (["EADDRINUSE", "EACCES"].includes(e.code) && tryPort < lastPort) server.listen(++tryPort, "127.0.0.1"); else process.exit(1); });
server.on("listening", () => {
  port = server.address().port; fs.writeFileSync(F.server, JSON.stringify({ port, pid: process.pid, version: VERSION }));
  setInterval(() => { try { follow(); } catch {} }, 150);
  setInterval(() => { for (const c of clients) c.write(": beat\n\n"); if (!clients.size && Date.now() - lastSeen > IDLE_MS) quit(); }, 15000);
});
process.on("SIGTERM", quit); process.on("SIGINT", quit);
server.listen(tryPort, "127.0.0.1");
