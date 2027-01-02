// scripts/build.mjs
// Bundle the page into site/, beside the engine's wasm and worker files.
// The data (site/data/) and the search index (site/search/) are written
// before this, by mantle.make_data and mantle.search.index with
// scripts/build-bm25.mjs. Paths are from the repository root, wherever
// this is run from. `--root` is the record's repository, whose templates (ADR-tmpy9oim) are
// bundled beside the page; it is needed only where views.yaml names one.
import { build } from "esbuild";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { buildTemplates, headerHtml, templatesOf } from "./templates.mjs";
import { checkPages, checkTemplates } from "./check-templates.mjs";
import { createHash } from "node:crypto";
import { headerOf } from "../src/core/header.js";
import { shell } from "../src/core/shell.js";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const { values } = parseArgs({ options: { root: { type: "string" } } });
const root = values.root ? resolve(values.root) : null; // from where this was run
process.chdir(new URL("..", import.meta.url).pathname);
const dist = "node_modules/@duckdb/duckdb-wasm/dist";
// A site built without the search index is told so, and offers no search.
const searchIndex = existsSync("site/search/manifest.json") && existsSync("site/search/bm25.json");
// What a conversation with the record reads, where the site offers one (views.yaml `search.talk`, ADR-tmpntd23).
const talk = searchIndex ? JSON.parse(readFileSync("site/search/manifest.json", "utf8")).talk ?? null : null;
mkdirSync("site", { recursive: true });
// A browser keeps a file for as long as its host says, ten minutes on GitHub
// Pages, and each on its own clock. So a page's scripts are asked for by what
// is in them: a new page never runs with an old one.
const versioned = (name, path) => `${name}?v=${createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 12)}`;
const viewer = "src/vendor/strata-g-graph.js";
const facts = "site/data/manifest.json";
const manifest = existsSync(facts) ? JSON.parse(readFileSync(facts, "utf8")) : {};
const named = templatesOf({ pages: manifest.publication?.pages });
const own = manifest.templates ?? {}; // the site's, for pages mantle ships
if ((named.length || Object.keys(own).length) && !root) throw new Error(`views.yaml names templates (${[...named, ...Object.values(own)].join(", ")}): name the record's repository with --root`);
await checkTemplates(named, root, { own, names: manifest.names }).then(() => checkPages(own, root)).catch((error) => { console.error(error.message); process.exit(1); });
await buildTemplates({ templates: named, site: own, without: [...(searchIndex ? [] : ["search"]), ...(talk ? [] : ["talk"])], root }, "site/templates");
await build({
  entryPoints: { app: "src/main.js" }, bundle: true, format: "esm", minify: true,
  outdir: "site", define: { __SEARCH_INDEX__: JSON.stringify(searchIndex), __TALK__: JSON.stringify(talk), __TEMPLATES__: JSON.stringify(versioned("templates/templates.js", "site/templates/templates.js")), __GRAPH_VIEWER__: JSON.stringify(versioned("strata-g-graph.js", viewer)) },
});
for (const f of ["duckdb-mvp.wasm", "duckdb-eh.wasm", "duckdb-browser-mvp.worker.js", "duckdb-browser-eh.worker.js"]) {
  copyFileSync(`${dist}/${f}`, `site/${f}`);
}
// The worker that runs the language model, and the runtime it loads, served from this site: left to itself
// the library asks a CDN for the runtime. A site without `talk` carries none of it (25 MB).
if (talk) {
  await build({ entryPoints: { "talk-worker": "src/talk-worker.js" }, bundle: true, format: "esm", minify: true, outdir: "site", logLevel: "error" });
  for (const f of ["ort-wasm-simd-threaded.asyncify.mjs", "ort-wasm-simd-threaded.asyncify.wasm"]) {
    copyFileSync(`node_modules/onnxruntime-web/dist/${f}`, `site/${f}`);
  }
}
const page = readFileSync("index.html", "utf8");
if (!page.includes('"./app.js"')) throw new Error("index.html has no script ./app.js to give a version");
const scripted = page.replace('"./app.js"', () => `"./${versioned("app.js", "site/app.js")}"`);
// The site's own name and links, where its data has been written (DP-007: without it, say so).
if (!existsSync(facts)) console.warn(`no ${facts}: the page is named mantle until its data is built (mantle.make_data)`);
const site = headerOf(manifest, { search: searchIndex, talk: Boolean(talk) });
writeFileSync("site/index.html", shell(scripted, site, await headerHtml(site, own.header, root)));
copyFileSync(viewer, "site/strata-g-graph.js");

if (!searchIndex) console.warn("no site/search index: building without search (mantle.search.index, then scripts/build-bm25.mjs)");

// The Parquet extension, served from this site so a page names no third
// party (R8). DuckDB asks for <repository>/<version>/<platform>/…; the
// files are pinned by hash, fetched once at build, and never committed.
const EXTENSIONS = {
  "v1.1.1/wasm_eh/parquet.duckdb_extension.wasm": "e24fb2953c6a80e32d17fa3921f90f1f05ccbfa40f382e77702c1e6af9b79479",
  "v1.1.1/wasm_mvp/parquet.duckdb_extension.wasm": "e73e280539207f51ca56f3d302ca6051182ef6213999fae9f809bfe2113b9311",
};
for (const [path, sha256] of Object.entries(EXTENSIONS)) {
  const out = `site/extensions/${path}`;
  let bytes = existsSync(out) ? readFileSync(out) : null;
  if (!bytes) {
    const res = await fetch(`https://extensions.duckdb.org/${path}`);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status} from extensions.duckdb.org`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== sha256) throw new Error(`${path}: sha256 ${got}, not the pinned ${sha256}`);
  mkdirSync(out.slice(0, out.lastIndexOf("/")), { recursive: true });
  writeFileSync(out, bytes);
}
console.log("built site/");
