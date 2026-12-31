// src/core/hover.js
// The hover text of links to documents (views.yaml `hover`, mantle/hover.py):
// the query that reads it, and a store that asks for each code once.

/** The query reading the hover text of `codes`, one row (code, text) per code that has one. */
export function hoverQuery(codes) {
  const list = [...new Set(codes)].map((c) => `'${String(c).replaceAll("'", "''")}'`).join(", ");
  return { files: ["hovers.parquet"], sql: `SELECT code, text FROM 'hovers.parquet' WHERE code IN (${list})` };
}

/** Hover texts read through `rows`, a function of a query. */
export function hoverTexts(rows) {
  const asked = new Map(); // code -> a promise of its text, or null when it has none
  return {
    /** Asks, in one query, for those of `codes` not asked for before; resolves when all of `codes` are in. */
    async load(codes) {
      const fresh = [...new Set(codes)].filter((c) => !asked.has(c));
      if (fresh.length) {
        const read = Promise.resolve(rows(hoverQuery(fresh))).then((found) => new Map(found.map((r) => [r.code, r.text])));
        for (const c of fresh) {
          const text = read.then((texts) => texts.get(c) || null);
          text.catch(() => {}); // `read` is what reports a failure
          asked.set(c, text);
        }
        // A read that failed is asked again next time.
        await read.catch((error) => { for (const c of fresh) asked.delete(c); throw error; });
      }
      await Promise.all(codes.map((c) => asked.get(c)));
    },
    /** The text of `code`, or null when it has none. */
    async of(code) {
      await this.load([code]);
      return asked.get(code);
    },
  };
}
