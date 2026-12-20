// experiments/duckdb-views/src/core/view.js
// A view as a query: what one page of it asks the engine for. No DOM, no
// engine: the page state comes in as a string, SQL goes out, and anything
// the view does not declare is refused by name (mantle DP-007).

/** The literature view, as nucleation's `docs/literature/README.md` shows it. */
export const LITERATURE = {
  name: "literature",
  title: "Works",
  file: "literature.parquet",
  // The columns a page sorts or filters by, apart from the rest. Parquet
  // stores row groups one after another, so reading one column for every
  // row reads past every group's other columns; a sort over the main file
  // fetched all of it. The index holds only what the keys phase reads.
  index: "literature.index.parquet",
  indexColumns: ["number", "title", "status", "published"],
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
  return { sort, dir, page, status: q.get("status") ?? "" };
}

const where = (state) => (state.status ? ` WHERE ${ident("status")} = ${literal(state.status)}` : "");

export function countQuery(view, state) {
  return `SELECT count(*) AS n FROM '${view.index}'${where(state)}`;
}

// A page, in two phases. `ORDER BY … LIMIT` alone makes the engine read every
// column of every row to keep the top N, summaries included. Asking first
// for the page's keys reads only the sort column and the key; fetching
// those rows by key then reads only the row groups that hold them, which
// the file's row-group statistics say, since it is written sorted by key.
export function keysQuery(view, state) {
  const order = `${ident(state.sort)} ${state.dir.toUpperCase()} NULLS LAST, ${ident(view.key)} ASC`;
  const offset = (state.page - 1) * view.pageSize;
  return `SELECT ${ident(view.key)} FROM '${view.index}'${where(state)} ORDER BY ${order} LIMIT ${view.pageSize} OFFSET ${offset}`;
}

export function rowsQuery(view, keys) {
  if (keys.length === 0) return null;
  for (const k of keys) {
    if (typeof k !== "number" || !Number.isInteger(k)) throw new Error(`key \`${k}\` is not a whole number`);
  }
  const cols = view.columns.map((c) => ident(c.name)).join(", ");
  const key = ident(view.key);
  // One lookup per key. A page sorted by anything but the key holds keys
  // from across the whole file, so one range (BETWEEN min AND max) spans
  // every row group, and DuckDB prunes row groups by range, not by the
  // values of an IN list. Each `= k` branch prunes to the one group whose
  // statistics hold k.
  return keys.map((k) => `SELECT ${cols} FROM '${view.file}' WHERE ${key} = ${k}`).join(" UNION ALL ");
}

export function statusQuery(view) {
  return `SELECT ${ident("status")} AS status, count(*) AS n FROM '${view.index}' GROUP BY 1 ORDER BY 2 DESC`;
}
