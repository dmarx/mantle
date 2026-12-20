// experiments/duckdb-views/src/core/view.js
// Routes and the queries a page asks the engine. No DOM, no engine: the
// route comes in as a string, SQL goes out, and anything undeclared is
// refused by name (mantle DP-007). Every query is shaped so that the
// file's row-group statistics (min/max) pick the few groups that answer
// it, and every file is a shard of bounded size, so its footer (which a
// first read fetches whole) is bounded too: a page reads what it shows,
// whatever the record's size (ADR-001, R3). Each query names the shard
// files it reads, computed from the route alone, with the build's
// manifest.json for the counts.

/** The literature view, as nucleation's `docs/literature/README.md` shows it. */
export const LITERATURE = {
  name: "literature",
  title: "Literature",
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
  documents: (k) => `documents.${k}.parquet`,
  links: (k) => `links.${k}.parquet`,
  // One copy of the rows per sort, ranked in that order, and another sorted
  // by status first; both cut into shards of `shardRows` ranks.
  sorted: (sort, k) => `literature.by-${sort}.${k}.parquet`,
  sortedByStatus: (sort, k) => `literature.by-status-${sort}.${k}.parquet`,
};

/** 32-bit FNV-1a over UTF-8: which document shard a code is in (make_data.py agrees). */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h >>> 0;
}
export const shardOf = (code, shards) => fnv1a(code) % shards;

const ident = (name) => `"${name.replaceAll('"', '""')}"`;
const literal = (text) => `'${String(text).replaceAll("'", "''")}'`;

/** A route from a location hash: `#/literature?sort=title&page=2` or `#/doc/LIT-001`. */
export function parseRoute(hash, view) {
  const raw = hash.replace(/^#/, "") || "/literature";
  const [path, query = ""] = raw.split("?");
  const doc = path.match(/^\/doc\/(.+)$/);
  if (doc) return { kind: "doc", code: decodeURIComponent(doc[1]) };
  if (path !== "/literature" && path !== "/") throw new Error(`route \`${path}\` is not one this site serves`);
  const q = new URLSearchParams(query);
  const sort = q.get("sort") ?? view.columns.find((c) => c.sortable).name;
  if (!view.columns.some((c) => c.name === sort && c.sortable)) {
    throw new Error(`sort column \`${sort}\` is not one view \`${view.name}\` declares sortable`);
  }
  const dir = q.get("dir") ?? "asc";
  if (dir !== "asc" && dir !== "desc") throw new Error(`direction \`${dir}\` is neither asc nor desc`);
  const rawPage = q.get("page") ?? "1";
  const page = Number(rawPage);
  if (!/^\d+$/.test(rawPage) || page < 1) throw new Error(`page \`${rawPage}\` is not a positive whole number`);
  return { kind: "list", sort, dir, page, status: q.get("status") ?? "" };
}

/**
 * One page of the list: a rank range of the copy in that sort, read from
 * the one or two shards holding it. A filtered page reads the copy sorted
 * by status, from the status's first rank on. A descending page is the
 * ascending ranks read from the end.
 */
export function listQuery(view, state, manifest) {
  let first = 0;
  let total = manifest.statuses.reduce((a, s) => a + s.n, 0);
  if (state.status) {
    const s = manifest.statuses.find((x) => x.status === state.status);
    if (!s) throw new Error(`status \`${state.status}\` has no works; the build counted ${manifest.statuses.map((x) => x.status).join(", ")}`);
    [first, total] = [s.offset, s.n];
  }
  const size = manifest.pageSize;
  const pages = Math.max(1, Math.ceil(total / size));
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);
  let lo = (state.page - 1) * size;
  let hi = Math.min(lo + size, total) - 1;
  if (state.dir === "desc") [lo, hi] = [total - 1 - hi, total - 1 - lo];
  [lo, hi] = [first + lo, first + hi];
  const name = state.status ? view.sortedByStatus : view.sorted;
  const files = [];
  for (let k = Math.floor(lo / manifest.shardRows); k <= Math.floor(hi / manifest.shardRows); k++) files.push(name(state.sort, k));
  const cols = view.columns.map((c) => ident(c.name)).join(", ");
  const sql = `SELECT ${cols} FROM read_parquet([${files.map(literal).join(", ")}])`
    + ` WHERE ${ident("rank")} BETWEEN ${lo} AND ${hi} ORDER BY ${ident("rank")} ${state.dir.toUpperCase()}`;
  return { files, sql, total, pages };
}

export function docQuery(view, code, manifest) {
  const file = view.documents(shardOf(code, manifest.documentShards));
  return { files: [file], sql: `SELECT * FROM '${file}' WHERE ${ident("code")} = ${literal(code)}` };
}

export function linksQuery(view, code, manifest) {
  const file = view.links(shardOf(code, manifest.documentShards));
  return {
    files: [file],
    sql: `SELECT ${["dir", "relation", "other", "other_title"].map(ident).join(", ")} FROM '${file}'`
      + ` WHERE ${ident("doc")} = ${literal(code)} ORDER BY ${ident("dir")} DESC, ${ident("relation")}, ${ident("other")}`,
  };
}
