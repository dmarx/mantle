// experiments/duckdb-views/build.mjs
// Bundle the page into site/, beside the engine's wasm and worker files.
// The data (site/data/) is written separately by make_data.py.
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";

const dist = "node_modules/@duckdb/duckdb-wasm/dist";
mkdirSync("site", { recursive: true });
await build({ entryPoints: ["src/main.js"], bundle: true, format: "esm", minify: true, outfile: "site/app.js" });
for (const f of ["duckdb-mvp.wasm", "duckdb-eh.wasm", "duckdb-browser-mvp.worker.js", "duckdb-browser-eh.worker.js"]) {
  copyFileSync(`${dist}/${f}`, `site/${f}`);
}
copyFileSync("index.html", "site/index.html");
console.log("built site/");
