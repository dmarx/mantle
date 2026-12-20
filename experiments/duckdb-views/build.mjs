// experiments/duckdb-views/build.mjs
// Bundle the page into site/, beside the engine's wasm and worker files.
// The data (site/data/) is written separately by make_data.py and
// make_pages.py. The engine is its own chunk (splitting), which the page
// imports only for a search, so first paint never downloads it.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const dist = "node_modules/@duckdb/duckdb-wasm/dist";
mkdirSync("site", { recursive: true });
await build({
  entryPoints: { app: "src/main.js" }, bundle: true, format: "esm", minify: true,
  splitting: true, outdir: "site", chunkNames: "chunk-[hash]", metafile: false,
});
for (const f of ["duckdb-mvp.wasm", "duckdb-eh.wasm", "duckdb-browser-mvp.worker.js", "duckdb-browser-eh.worker.js"]) {
  copyFileSync(`${dist}/${f}`, `site/${f}`);
}
copyFileSync("index.html", "site/index.html");

// The Parquet extension, served from this site so search names no third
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
