// experiments/duckdb-views/src/core/view.js
// A view's declaration, its page state, and the one query a page asks the
// engine for (a search). No DOM, no engine: the state comes in as a string,
// SQL goes out, and anything the view does not declare is refused by name
// (mantle DP-007).

/** The literature view, as nucleation's `docs/literature/README.md` shows it. */
export const LITERATURE = {
  name: "literature",
  title: "Works",
  // The columns a search sorts or filters by, and each row's ordinal (its
  // position in key order), which says which key-order page holds it.
  // Whole rows are never read through the engine.
  index: "literature.index.parquet",
  indexColumns: ["number", "ordinal", "title", "status", "published"],
  pageSize: 50,
  key: "number",
  columns: [
    { name: "number", label: "#", sortable: true },
    { name: "code", label: "Code", sortable: false },
    { name: "title", label: "Title", sortable: true },
    { name: "summary", label: "Summary", sortable: false },
    { name: "status", label: "Status", sortable: true },
    { name: "published", label: "Published", sortable: true },
  ],
};

const ident = (name) => `"${name.replaceAll('"', '""')}"`;
const literal = (text) => `'${String(text).replaceAll("'", "''")}'`;

/** Page state from a location hash like `#?sort=title&dir=desc&page=2`. */
export function parseState(hash, view) {
  const q = new URLSearchParams(hash.replace(/^#\??/, ""));
  const sort = q.get("sort") ?? view.columns.find((c) => c.sortable).name;
  if (!view.columns.some((c) => c.name === sort && c.sortable)) {
    throw new Error(`sort column \`${sort}\` is not one view \`${view.name}\` declares sortable`);
  }
  const dir = q.get("dir") ?? "asc";
  if (dir !== "asc" && dir !== "desc") {
    throw new Error(`direction \`${dir}\` is neither asc nor desc`);
  }
  const rawPage = q.get("page") ?? "1";
  const page = Number(rawPage);
  if (!/^\d+$/.test(rawPage) || page < 1) {
    throw new Error(`page \`${rawPage}\` is not a positive whole number`);
  }
  return { sort, dir, page, status: q.get("status") ?? "", q: (q.get("q") ?? "").trim() };
}

function where(state) {
  const terms = [];
  if (state.status) terms.push(`${ident("status")} = ${literal(state.status)}`);
  // `contains`, not LIKE: a search is literal text, and LIKE would read
  // its % and _ as wildcards.
  if (state.q) terms.push(`contains(lower(${ident("title")}), lower(${literal(state.q)}))`);
  return terms.length ? ` WHERE ${terms.join(" AND ")}` : "";
}

/** Whether a state needs the query engine: no precomputed page holds a search. */
export const needsEngine = (state) => Boolean(state.q);

// A search, in one scan of the index: the page's ordinals (each row's
// position in key order) and, beside each, how many rows match. The rows
// themselves come from the key-order pages (core/precomputed.js), so the
// engine never reads a summary. A filtered window count is evaluated before
// LIMIT, so it is the whole match count, not the page's.
export function searchQuery(view, state) {
  // Descending is exactly ascending reversed, nulls and ties included, so
  // the engine and the precomputed pages (read backwards) agree on order.
  const order = state.dir === "asc"
    ? `${ident(state.sort)} ASC NULLS LAST, ${ident(view.key)} ASC`
    : `${ident(state.sort)} DESC NULLS FIRST, ${ident(view.key)} DESC`;
  const offset = (state.page - 1) * view.pageSize;
  return `SELECT ${ident("ordinal")}, count(*) OVER () AS n FROM '${view.index}'${where(state)}`
    + ` ORDER BY ${order} LIMIT ${view.pageSize} OFFSET ${offset}`;
}
