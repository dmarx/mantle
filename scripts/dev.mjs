// scripts/dev.mjs
// See a change to a record's site as it is made: builds the site, serves it, and when a file of the record or one of its
// templates is saved makes again only what that needs, then reloads the page. What stops a build is shown in the page.
//
//   npm run dev ../my-record
//
//   --port 8000   where to serve it
//   --built       start from what site/ holds, for a record that takes long to build, when it was last built from it
//
// It also writes the record a jsconfig.json where it has none, so an editor can complete "mantle" (ADR-tmplhll7).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, watch, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { recordTypes } from "./check-templates.mjs";
import { listen, plan, reason } from "./dev-plan.mjs";
import { serve } from "./serve.mjs";
import { filesOf } from "./templates.mjs";

const MANTLE = fileURLToPath(new URL("..", import.meta.url));
const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "8000" }, built: { type: "boolean", default: false } } });
const root = resolve(positionals[0] ?? MANTLE);
if (!existsSync(join(root, "luria.yaml"))) { console.error(`${root} has no luria.yaml: name the record's repository, as in npm run dev ../my-record`); process.exit(1); }
const site = join(MANTLE, "site");
// What a build writes. Where the record is mantle's own these are inside it, and each build would start the next.
const MADE = new Set(["site", "build", "models"].map((d) => join(MANTLE, d)));

function run(command, args) {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd: MANTLE });
    let said = "";
    for (const out of [child.stdout, child.stderr]) out.on("data", (d) => { said += d; });
    child.on("error", (error) => done({ ok: false, said: error.message }));
    child.on("close", (code) => done({ ok: code === 0, said }));
  });
}
const node = (...args) => run(process.execPath, args);
const all = () => run(join(MANTLE, "scripts/build-site.sh"), [root]);

let uses = {}; // the files each page of the record's own is made of
let failed = false;
let state = { state: "building", text: "Building the site…" };
const pages = new Set(); // the open pages' connections
const tell = (next) => { state = next; for (const res of pages) res.write(`data: ${JSON.stringify(next)}\n\n`); };

async function make(what) {
  const from = performance.now();
  tell({ state: "building", text: "Building…" });
  const done = what.site ? [await all()] : await Promise.all([
    node("scripts/build.mjs", "--root", root),
    ...(what.pages.length ? [node("scripts/publish.mjs", "--data", "site/data", "--pages", "site/data/pages", "--root", root, "--only", what.pages.join(","))] : []),
  ]);
  const wrong = done.filter((d) => !d.ok);
  failed = wrong.length > 0;
  if (failed) {
    const text = [...new Set(wrong.map((d) => reason(d.said)))].join("\n");
    console.error(`\n${text}\n`);
    tell({ state: "failed", text });
    return;
  }
  const manifest = JSON.parse(readFileSync(join(site, "data/manifest.json"), "utf8"));
  const own = (manifest.publication?.pages ?? []).filter((p) => p.template);
  uses = Object.fromEntries(await Promise.all(own.map(async (p) => [p.name, await filesOf(p.template, root)])));
  editor(manifest, [...own.map((p) => p.template), ...Object.values(manifest.templates ?? {})]);
  console.log(`built in ${((performance.now() - from) / 1000).toFixed(1)} s`);
  tell({ state: "built", text: "" });
  state = { state: "", text: "" }; // for a page opened from here on, which has it
}

/** An editor finds "mantle" and its types here, and the record's own names, where the repository says nothing of its own. */
function editor(manifest, templates) {
  if (!templates.length) return;
  mkdirSync(join(MANTLE, "build"), { recursive: true });
  if (manifest.names) writeFileSync(join(MANTLE, "build/record.ts"), recordTypes(manifest.names));
  const path = join(root, "jsconfig.json");
  if (existsSync(path) || existsSync(join(root, "tsconfig.json")) || root === resolve(MANTLE)) return;
  const at = (p) => `${relative(root, join(MANTLE, p))}`;
  writeFileSync(path, `${JSON.stringify({
    compilerOptions: { checkJs: false, strict: false, jsx: "react-jsx", module: "esnext", moduleResolution: "bundler", target: "esnext", skipLibCheck: true, noEmit: true, types: [], allowImportingTsExtensions: true,
      paths: { "mantle/record": [at("build/record.ts")], "mantle/pages/*": [at("templates/*.jsx")], mantle: [at("src/components/index.tsx")], react: [at("node_modules/@types/react")], "react/*": [at("node_modules/@types/react/*")] } },
    include: [...new Set(templates.map((t) => t.split("/")[0]))],
  }, null, 2)}\n`);
  console.log("wrote jsconfig.json, so your editor can complete \"mantle\". It points at this copy of mantle, so keep it out of git.");
}

// One build at a time, of everything saved since the last began.
let waiting = new Set();
let running = false;
let soon = null;
async function next() {
  if (running || !waiting.size) return;
  const what = plan([...waiting], { uses, failed });
  waiting = new Set();
  if (!what) return;
  running = true;
  await make(what).catch((error) => { failed = true; tell({ state: "failed", text: error.message }); });
  running = false;
  next();
}
function saved(path) {
  waiting.add(path);
  clearTimeout(soon);
  soon = setTimeout(next, 80); // an editor may write a file more than once
}

serve(Number(values.port), site, { fresh: true, first(req, res) {
  const { pathname } = new URL(req.url, "http://x");
  if (pathname === "/mantle-dev") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    pages.add(res);
    req.on("close", () => pages.delete(res));
    if (state.state) res.write(`data: ${JSON.stringify(state)}\n\n`);
    else res.write(":\n\n");
    return true;
  }
  if (pathname !== "/" && pathname !== "/index.html") return false;
  const index = join(site, "index.html");
  const html = existsSync(index) ? readFileSync(index, "utf8") : "<!doctype html><title>mantle</title><body>";
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(`${html}<script>(${listen})()</script>`);
  return true;
} }).on("error", (error) => { console.error(error.code === "EADDRINUSE" ? `port ${values.port} is in use: name another with npm run dev ../my-record -- --port 8001` : error.message); process.exit(1); });
console.log(`http://localhost:${values.port}/, from ${root}`);

running = true;
await make(values.built ? { pages: [] } : { site: true });
running = false;
// Each folder but those no site is made of, which may hold more files than can be watched.
watch(root, (_, file) => file && saved(file));
for (const d of readdirSync(root, { withFileTypes: true })) {
  if (d.isDirectory() && !d.name.startsWith(".") && d.name !== "node_modules" && !MADE.has(join(root, d.name))) watch(join(root, d.name), { recursive: true }, (_, file) => file && saved(join(d.name, file)));
}
next();
