// scripts/build.mjs
// Bundle the page into site/, beside the engine's wasm and worker files.
// The data (site/data/) and the search index (site/search/) are written
// before this, by mantle.make_data and mantle.search.index with
// scripts/build-bm25.mjs. Paths are from the repository root, wherever
// this is run from.
//
// STRATA_G, when set, is a directory holding a built strata-g, which becomes
// the site's graph page (graph-app.mjs). Without it the site has none.
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { APP_DIR, installGraphApp, pinned } from "./graph-app.mjs";

const graphApp = process.env.STRATA_G ? resolve(process.env.STRATA_G) : null; // from where this was run
process.chdir(new URL("..", import.meta.url).pathname);
const dist = "node_modules/@duckdb/duckdb-wasm/dist";
// A site built without the search index is told so, and offers no search.
const searchIndex = existsSync("site/search/manifest.json") && existsSync("site/search/bm25.json");
mkdirSync("site", { recursive: true });
if (graphApp) await installGraphApp(graphApp, "site");
else rmSync(`site/${APP_DIR}`, { recursive: true, force: true });
await build({
  entryPoints: { app: "src/main.js" }, bundle: true, format: "esm", minify: true,
  outdir: "site", define: { __SEARCH_INDEX__: JSON.stringify(searchIndex), __GRAPH_APP__: JSON.stringify(Boolean(graphApp)) },
});
for (const f of ["duckdb-mvp.wasm", "duckdb-eh.wasm", "duckdb-browser-mvp.worker.js", "duckdb-browser-eh.worker.js"]) {
  copyFileSync(`${dist}/${f}`, `site/${f}`);
}
copyFileSync("index.html", "site/index.html");

if (!searchIndex) console.warn("no site/search index: building without search (mantle.search.index, then scripts/build-bm25.mjs)");

// The Parquet extension, served from this site so a page names no third
// party (R8). DuckDB asks for <repository>/<version>/<platform>/…; the
// files are pinned by hash, fetched once at build, and never committed.
const EXTENSIONS = {
  "v1.1.1/wasm_eh/parquet.duckdb_extension.wasm": "e24fb2953c6a80e32d17fa3921f90f1f05ccbfa40f382e77702c1e6af9b79479",
  "v1.1.1/wasm_mvp/parquet.duckdb_extension.wasm": "e73e280539207f51ca56f3d302ca6051182ef6213999fae9f809bfe2113b9311",
};
for (const [path, sha256] of Object.entries(EXTENSIONS)) {
  await pinned(`site/extensions/${path}`, `https://extensions.duckdb.org/${path}`, sha256);
}
console.log("built site/");
