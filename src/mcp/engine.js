// src/mcp/engine.js
// The page's query engine, outside a browser: DuckDB-WASM, the same package
// and version the page loads (src/engine.js), in its Node build, as
// scripts/check-graph.mjs runs it. It answers the page's own queries
// (src/core/view.js, src/core/terms.js): each names the shard files it
// reads, and each is registered the first time by its local path, which
// the source gives (src/mcp/source.js), so the SQL runs unchanged.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { plainRow } from "../core/plain.js";

const require = createRequire(import.meta.url);

/** An engine over one build: `fileFor(name)` resolves a data file's name to a local path. */
export async function connect(fileFor) {
  const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs");
  const dist = dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"));
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: join(dist, "duckdb-mvp.wasm"), mainWorker: join(dist, "duckdb-node-mvp.worker.cjs") },
    eh: { mainModule: join(dist, "duckdb-eh.wasm"), mainWorker: join(dist, "duckdb-node-eh.worker.cjs") },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate(() => {});
  const conn = db.connect();
  const registered = new Set();
  return {
    /** Rows of a query the page would run, as plain values (core/plain.js). */
    async rows({ files, sql }) {
      for (const file of files) {
        if (registered.has(file)) continue;
        db.registerFileURL(file, await fileFor(file), duckdb.DuckDBDataProtocol.NODE_FS, false);
        registered.add(file);
      }
      return conn.query(sql).toArray().map((r) => plainRow(r.toJSON()));
    },
  };
}
