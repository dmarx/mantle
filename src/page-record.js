// src/page-record.js
// The record server's tools (src/mcp/record.js) in the page, over the site
// it is on and the search and query engine it already has: what a
// conversation with the record calls is what an agent is given over MCP.
import { openRecord } from "./mcp/record.js";
import { plainRow } from "./core/plain.js";

/** `searcher` and `engine` as src/main.js makes them, once per visit; `manifest` the site's data manifest. */
export function pageRecord({ searcher, engine, manifest }) {
  const snapshot = async () => {
    const data = await manifest();
    return {
      id: "page", data, search: (await searcher()).manifest, site: null, asOf: { ...data.build, source: "page" }, searcher,
      engine: async () => { const { db } = await engine(); return { rows: async (q) => (await db.rows(q)).map(plainRow) }; },
    };
  };
  // A page is one build for as long as it is open, so it never looks for a newer one.
  return openRecord({ kind: "page", where: "this site", snapshot }, { refresh: Infinity });
}
