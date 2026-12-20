// experiments/duckdb-views/src/search.js
// The query engine, loaded only for a page no precomputed file answers (a
// title search). The page imports this module on demand, so its code and
// DuckDB's wasm cost nothing until a reader searches (mantle ADR-008: an
// optional engine behind a probe).
import * as duckdb from "@duckdb/duckdb-wasm";
import { searchQuery } from "./core/view.js";

function probe() {
  if (typeof WebAssembly !== "object") throw new Error("this browser has no WebAssembly, which search needs");
  if (typeof Worker !== "function") throw new Error("this browser has no Web Workers, which search runs in");
}

let connecting;

async function connect(view, dataURL, mark) {
  probe();
  const base = new URL(".", import.meta.url).href;
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: `${base}duckdb-mvp.wasm`, mainWorker: `${base}duckdb-browser-mvp.worker.js` },
    eh: { mainModule: `${base}duckdb-eh.wasm`, mainWorker: `${base}duckdb-browser-eh.worker.js` },
  });
  const worker = new Worker(bundle.mainWorker);
  const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING), worker);
  await db.instantiate(bundle.mainModule);
  await db.registerFileURL(view.index, new URL(view.index, dataURL).href, duckdb.DuckDBDataProtocol.HTTP, false);
  const conn = await db.connect();
  // Fetch the Parquet extension from this site, not extensions.duckdb.org:
  // a page that names no third party should not call one (R8).
  await conn.query(`SET custom_extension_repository = '${base}extensions'`);
  mark("engine");
  return conn;
}

const rows = async (conn, sql) => (await conn.query(sql)).toArray().map((r) => r.toJSON());

/** One page of a search: its rows' ordinals, in order, and how many rows match. */
export async function search(view, state, dataURL, mark) {
  connecting ??= connect(view, dataURL, mark);
  const conn = await connecting;
  const found = await rows(conn, searchQuery(view, state));
  return { ordinals: found.map((r) => Number(r.ordinal)), total: Number(found[0]?.n ?? 0) };
}
