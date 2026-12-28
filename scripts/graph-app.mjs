// scripts/graph-app.mjs
// Install a built strata-g (the static build of the app, its web/dist)
// into site/strata-g/, set to open on this site's record (ADR-029).
// scripts/build.mjs runs it when STRATA_G names the build's directory.
//
// The app is configured, not patched: its `local-config.yaml` says what it
// opens and where its engine fetches extensions from. Both are this site,
// so the page names no third party (ADR-001 R8).
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const APP_DIR = "strata-g";

/** What the app reads at startup. Addresses are relative to its own page. */
export const APP_CONFIG = `# Written by mantle (scripts/graph-app.mjs): this app opens on the record of
# the site it is part of, and takes DuckDB's extensions from beside it.
open:
  backend: luria-record
  source: ../
duckdb:
  extension_repository: ./extensions
`;

// DuckDB's Parquet extension for each engine version an app may carry, by hash.
export const APP_EXTENSIONS = {
  "v1.5.4": {
    wasm_eh: "4845705bbd69fc9ad52878d96a505c73cae4a6c509822079cc2413e5eb437f95",
    wasm_mvp: "b64c255a7f7d06cc234535b2f0ecab345fda91bffff5509d3179004bc13aa19a",
  },
};

/** The DuckDB version a wasm build is: the newest it names, since it also names every storage version before it. */
export function engineVersion(bytes) {
  const found = [...Buffer.from(bytes).toString("latin1").matchAll(/(?<![\w.])v(\d+)\.(\d+)\.(\d+)(?![\w.-])/g)]
    .map((m) => m.slice(1, 4).map(Number));
  if (!found.length) return null;
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return `v${found.at(-1).join(".")}`;
}

/** A pinned file, from `out` when it is there and from `url` otherwise; refused when it is not the one pinned. */
export async function pinned(out, url, sha256) {
  let bytes = existsSync(out) ? readFileSync(out) : null;
  if (!bytes) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== sha256) throw new Error(`${url}: sha256 ${got}, not the pinned ${sha256}`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, bytes);
}

/** Copy the build in `from` into `site`, configured, with the extensions its engine asks for. */
export async function installGraphApp(from, site, extensions = APP_EXTENSIONS) {
  const wasm = existsSync(join(from, "assets")) ? readdirSync(join(from, "assets")).find((f) => /^duckdb-eh.*\.wasm$/.test(f)) : null;
  if (!existsSync(join(from, "index.html")) || !wasm) {
    throw new Error(`${from}: not a built strata-g: it needs index.html and assets/duckdb-eh*.wasm`);
  }
  const version = engineVersion(readFileSync(join(from, "assets", wasm)));
  if (!extensions[version]) {
    throw new Error(`${from}: its DuckDB is ${version}, and scripts/graph-app.mjs pins extensions for ${Object.keys(extensions).join(", ")}`);
  }
  const to = join(site, APP_DIR);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  writeFileSync(join(to, "local-config.yaml"), APP_CONFIG);
  for (const [platform, sha256] of Object.entries(extensions[version])) {
    const path = `${version}/${platform}/parquet.duckdb_extension.wasm`;
    await pinned(join(to, "extensions", path), `https://extensions.duckdb.org/${path}`, sha256);
  }
}
