// src/core/hover.js
// The hover text of the document links on a page (views.yaml `hover`,
// mantle/hover.py): which links want one, and the one query that reads it.

/** The links in `root` that link a document and have no title yet. */
export function hoverLinks(root) {
  return [...root.querySelectorAll("a[data-doc]:not([title])")];
}

/** The query reading the hover text of `codes`, one row (code, text) per code that has one. */
export function hoverQuery(codes) {
  const list = [...new Set(codes)].map((c) => `'${String(c).replaceAll("'", "''")}'`).join(", ");
  return { files: ["hovers.parquet"], sql: `SELECT code, text FROM 'hovers.parquet' WHERE code IN (${list})` };
}

/** Set each link's title from `rows`; a link whose code has no row is left alone. */
export function applyHovers(links, rows) {
  const text = new Map(rows.map((r) => [r.code, r.text]));
  for (const a of links) {
    const t = text.get(a.dataset.doc);
    if (t) a.title = t;
  }
}
