// experiments/duckdb-views/src/engine.js
// Start DuckDB-WASM behind a capability probe (mantle ADR-008). A query
// names the shard files it reads; each is registered by URL the first time,
// so DuckDB reads it with HTTP range requests: the footer, then only the
// row groups its statistics pick.
import * as duckdb from "@duckdb/duckdb-wasm";
import { explain } from "./core/fetch-failure.js";

function probe() {
  if (typeof WebAssembly !== "object") throw new Error("this browser has no WebAssembly, which the query engine needs");
  if (typeof Worker !== "function") throw new Error("this browser has no Web Workers, which the query engine runs in");
}

export async function connect(dataURL) {
  probe();
  const base = new URL(".", import.meta.url).href;
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: `${base}duckdb-mvp.wasm`, mainWorker: `${base}duckdb-browser-mvp.worker.js` },
    eh: { mainModule: `${base}duckdb-eh.wasm`, mainWorker: `${base}duckdb-browser-eh.worker.js` },
  });
  const worker = new Worker(bundle.mainWorker);
  const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING), worker);
  await db.instantiate(bundle.mainModule);
  // `?io=direct` turns off DuckDB's read-ahead, to compare what it costs.
  const direct = new URLSearchParams(location.search).get("io") === "direct";
  const registered = new Set();
  const conn = await db.connect();
  // Fetch the Parquet extension from this site, not extensions.duckdb.org:
  // a page that names no third party should not call one (R8).
  await conn.query(`SET custom_extension_repository = '${base}extensions'`);
  return {
    async rows({ files, sql }) {
      for (const file of files) {
        if (registered.has(file)) continue;
        await db.registerFileURL(file, new URL(file, dataURL).href, duckdb.DuckDBDataProtocol.HTTP, direct);
        registered.add(file);
      }
      try {
        return (await conn.query(sql)).toArray().map((r) => r.toJSON());
      } catch (error) {
        // DuckDB forgets a file it failed to open, so a later query naming it would find nothing at all
        // ("No files found that match the pattern"). Drop and forget them, to register them afresh.
        for (const file of files) {
          if (!registered.delete(file)) continue;
          await db.dropFile(file).catch(() => {});
        }
        const checked = await Promise.all(files.map(async (file) => {
          const url = new URL(file, dataURL).href;
          const status = await fetch(url, { method: "HEAD", cache: "no-store" }).then((r) => r.status, () => null);
          return { file, url, status };
        }));
        throw explain(error, checked);
      }
    },
  };
}
