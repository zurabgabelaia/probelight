"use strict";
// node --test tests/galaxy.test.js   Runs the real scripts in a temporary folder, on Windows and Mac.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { spawnSync } = require("child_process");
const S = f => path.join(__dirname, "..", "scripts", f), { inRoots, rootsFrom, scan, checkFolder } = require(S("lib.js")), { commandLabel, eventFrom } = require(S("log.js"));

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "galaxy test "))), data = path.join(tmp, "data"), code = path.join(tmp, "My Code"), other = path.join(tmp, "private");
const file = path.join(code, "app", "src", "ünï code.js");
fs.mkdirSync(path.dirname(file), { recursive: true }); fs.mkdirSync(other); fs.writeFileSync(file, "SECRET CONTENT"); fs.writeFileSync(path.join(other, "tax.txt"), "x");
const env = { ...process.env, CLAUDE_PLUGIN_DATA: data, PROBELIGHT_NO_BROWSER: "1", PROBELIGHT_PORT: "18787" };
const run = (...a) => spawnSync(process.execPath, [S("galaxy.js"), data, ...a], { env, encoding: "utf8" });
const hook = o => { const r = spawnSync(process.execPath, [S("log.js")], { env, encoding: "utf8", input: typeof o === "string" ? o : JSON.stringify(o) }); assert.equal(r.status, 0); assert.equal(r.stdout + r.stderr, ""); };
const log = () => { try { return fs.readFileSync(path.join(data, "events.jsonl"), "utf8"); } catch { return ""; } };
const get = (port, p, headers = {}, method = "GET", body) => new Promise((ok, no) => {
  const q = http.request({ host: "127.0.0.1", port, path: p, method, headers }, r => { let b = ""; r.on("data", d => b += d); r.on("end", () => ok({ code: r.statusCode, body: b, headers: r.headers })); }); q.on("error", no); q.end(body); });
test.after(() => { run("stop"); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); });

test("Windows paths: backslashes, drive letter case, outside folders", () => {
  const roots = { Code: "C:/Users/me/Code" };
  assert.equal(inRoots("c:\\users\\me\\code\\app\\x.js", roots, "win32"), "C:/Users/me/Code/app/x.js");
  assert.equal(inRoots("C:\\Users\\me\\Code2\\x.js", roots, "win32"), null);
  assert.equal(inRoots("C:\\Users\\me\\Code\\..\\x.js", roots, "win32"), null);
  const e = eventFrom({ hook_event_name: "PreToolUse", tool_name: "PowerShell", cwd: "C:\\Users\\me\\Code\\app", tool_input: { command: "Get-ChildItem C:\\x" } }, roots, {}, "win32");
  assert.deepEqual([e.cwd, e.tool, e.label], ["C:/Users/me/Code/app", "Bash", "Get-ChildItem"]);
});
test("command labels never carry arguments", () => {
  const l = c => commandLabel(c).label;
  assert.equal(l("cd /x && git status --short"), "git status"); assert.equal(l("echo hunter2"), "echo"); assert.equal(l("TOKEN=abc curl x"), "shell");
  assert.equal(l("C:\\tools\\git.exe push"), "git push"); assert.equal(l("python -m pytest secret"), "tests: pytest"); assert.equal(l("mysql hunter2"), "mysql");
});
test("the version has a changelog entry", () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(__dirname, "..", ".claude-plugin", "plugin.json"), "utf8"));
  assert.equal(fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8").match(/^## (\S+)/m)[1], version);
});
test("same-named folders and the star budget", () => {
  assert.deepEqual(Object.keys(rootsFrom(["/a/src", "/b/src"])), ["src", "src (2)"]);
  assert.equal(scan(rootsFrom([code, other]), 1).files.length, 1); assert.equal(scan(rootsFrom([code, other])).files.length, 2);
});
test("folders that are missing, relative or too broad are refused", () => {
  for (const f of [path.join(tmp, "nope"), "relative", os.homedir(), path.parse(tmp).root, file]) assert.ok(checkFolder(f).error, f);
});
test("the whole trip: choose folders, log, serve, protect, pause, clear, stop", async () => {
  const edit = p => ({ hook_event_name: "PreToolUse", session_id: "s1", cwd: code, tool_name: "Edit", tool_input: { file_path: p, new_string: "SECRET CONTENT" } });
  hook(edit(file)); assert.equal(log(), "", "nothing is logged before folders are chosen");
  assert.match(run("open").stdout, /NEEDS_FOLDERS/);
  const out = run("open", code).stdout; assert.match(out, /OPEN: http/); const port = +out.match(/:(\d+)\//)[1];
  assert.equal(+run("open").stdout.match(/:(\d+)\//)[1], port, "a second open reuses the server");

  const map = await get(port, "/galaxy-data.js"); assert.match(map.body, /My Code\/app\/src\/ünï code\.js/); assert.doesNotMatch(map.body, /SECRET|tax\.txt/);
  assert.equal((await get(port, "/galaxy.html?live")).code, 200);
  assert.equal((await get(port, "/galaxy-data.js", { "Sec-Fetch-Site": "cross-site" })).code, 403);
  assert.equal((await get(port, "/galaxy-data.js", { "Sec-Fetch-Site": "same-site" })).code, 403);
  assert.equal((await get(port, "/galaxy-data.js", { Host: "evil.example" })).code, 403);
  assert.equal((await get(port, "/open", {}, "POST", "{}")).code, 403);
  assert.equal((await get(port, "/open", { Origin: `http://127.0.0.1:${port}` }, "POST", JSON.stringify({ path: "My Code/../private/tax.txt", how: "edit" }))).code, 404);

  const live = new Promise((ok, no) => { const q = http.get({ host: "127.0.0.1", port, path: "/events" }, r => { let b = ""; r.on("data", d => { b += d; const m = b.match(/data: (.*)\n/); if (m) { ok(JSON.parse(m[1])); q.destroy(); } }); }); q.on("error", () => {}); setTimeout(() => no(new Error("no live event")), 8000).unref(); });
  await new Promise(r => setTimeout(r, 400)); hook(edit(file));
  const e = await live; assert.equal(e.path, file.replace(/\\/g, "/")); assert.equal(e.tool, "Edit");
  hook({ ...edit(path.join(other, "tax.txt")), cwd: other }); hook("not json");
  hook({ ...edit(path.join(other, "tax.txt")) }); assert.doesNotMatch(log(), /SECRET|tax/);
  const h = JSON.parse((await get(port, "/history?path=" + encodeURIComponent("My Code/app/src/ünï code.js"))).body); assert.equal(h.events.length, 1);

  const before = log(); run("pause"); hook(edit(file)); assert.equal(log(), before); run("resume"); hook(edit(file)); assert.notEqual(log(), before);
  run("clear"); assert.equal(log(), "");
  assert.match(run("stop").stdout, /is stopped/); await assert.rejects(get(port, "/health"));
});
