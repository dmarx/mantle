// src/core/view.js
// Routes and the queries a page asks the engine. No DOM, no engine: the
// route comes in as a string, SQL goes out, and anything undeclared is
// refused by name (mantle DP-007). The views are the manifest's: one per
// scheme, as views.yaml declares them (make_data.py, views.py). Every
// query is shaped so that the file's row-group statistics (min/max) pick
// the few groups that answer it, and every file is a shard of bounded
// size, so its footer (which a first read fetches whole) is bounded too: a
// page reads what it shows, whatever the record's size (ADR-001, R3).
// Each query names the shard files it reads, computed from the route and
// the manifest alone.

/** 32-bit FNV-1a over UTF-8: which document shard a code is in (make_data.py agrees). */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h >>> 0;
}
export const shardOf = (code, shards) => fnv1a(code) % shards;

import { parseTermRoute, termHref } from "./terms.js";
import { parseManuscriptRoute } from "./manuscripts.js";

const ident = (name) => `"${name.replaceAll('"', '""')}"`;
const literal = (text) => `'${String(text).replaceAll("'", "''")}'`;
const LIST_KEYS = new Set(["sort", "dir", "page"]);

/** A graph view (a chain or a pattern outline, graph_sql.py) by name, or a refusal that lists the ones there are. */
export function graphNamed(manifest, name) {
  const graphs = manifest.graphs ?? [];
  const view = graphs.find((g) => g.name === name);
  if (!view) throw new Error(`no graph view \`${name}\`; the record's are ${graphs.map((g) => g.name).join(", ") || "none"}`);
  return view;
}

export const GRAPH_TABLES = ["nodes", "edges", "vals"];

/** A page's route (ADR-026): a composition laid out at build time, once or once per term of a vocabulary. */
export function pageRoute(manifest, name, term) {
  const pages = manifest.publication?.pages ?? [];
  const page = pages.find((p) => p.name === name);
  if (!page) throw new Error(`no page \`${name}\`; the site's are ${pages.map((p) => p.name).join(", ") || "none"}`);
  if (!page.each) {
    if (term !== null) throw new Error(`page \`${name}\` takes no term`);
    return { kind: "page", name, term: null, path: `${name}.md` };
  }
  const values = page.terms.map((t) => t.value);
  if (term === null) {
    throw new Error(`page \`${name}\` is one page per term of \`${page.each}\`: name one, such as #/page/${name}/${values[0]}`);
  }
  if (!values.includes(term)) throw new Error(`page \`${name}\` has no term \`${term}\`; its terms are ${values.join(", ")}`);
  return { kind: "page", name, term, path: `${name}/${term}.md` };
}

/**
 * The queries a graph view runs: the three graph files loaded whole, once per visit, as the tables its SQL
 * reads (they are small, and every view reads most of them), then the view's own SQL and its counts, as
 * compiled at build time (ADR-010). Nothing here decides anything about the record.
 */
export function graphQueries(view) {
  const files = GRAPH_TABLES.map((t) => `graph.${t}.parquet`);
  return {
    load: GRAPH_TABLES.map((t) => ({ files, sql: `CREATE TABLE IF NOT EXISTS ${t} AS SELECT * FROM 'graph.${t}.parquet'` })),
    rows: { files, sql: view.sql },
    counts: (view.counts ?? []).map((sql) => ({ files, sql })),
  };
}

/** A view by name, or a refusal that lists the ones there are. */
export function viewNamed(manifest, name) {
  const view = manifest.views.find((v) => v.name === name);
  if (!view) throw new Error(`no view \`${name}\`; the record's are ${manifest.views.map((v) => v.name).join(", ")}`);
  return view;
}

/**
 * A route from a location hash: `#/list` (every view), `#/list/LIT?sort=title&dir=desc&page=2&status=Active`
 * (one view, at most one filter, named by its field), `#/doc/LIT-001`, `#/graph/<name>`, or a term
 * index's `#/terms/<field>[/<value>]` (terms.js).
 * `#/literature…` is the LIT view, as the site's first route was.
 */
/**
 * Which part of the site a route is in: "docs" for a document of the docs scheme (views.yaml `docs`),
 * "talk" for a conversation with the record, "record" for any other page of the record, and null for a search, which reads both, and the front page.
 */
export function partOf(route, manifest) {
  if (route.kind === "search" || route.kind === "home") return null;
  if (route.kind === "talk") return "talk";
  const scheme = manifest.docs?.scheme;
  return scheme && route.kind === "doc" && route.code.startsWith(`${scheme}-`) ? "docs" : "record";
}

/** Whether `hash` is the site's own address, `#/`, which shows what views.yaml's `home` names (ADR-031). */
export const atFront = (hash) => (hash.replace(/^#/, "") || "/").split("?")[0] === "/";

export function parseRoute(hash, manifest) {
  // What the site opens on is views.yaml's `home` (ADR-031): a file, shown at `#/`, or one of the routes below.
  let raw = hash.replace(/^#/, "") || "/";
  if (raw.split("?")[0] === "/") {
    if (manifest.home?.kind === "file") return { kind: "home", path: manifest.home.path };
    raw = manifest.home?.route ?? (manifest.docs ? "/docs" : "/list");
  }
  const [path, query = ""] = raw.split("?");
  if (path === "/docs") {
    if (!manifest.docs) throw new Error("this site has no docs: its views.yaml names no `docs`");
    return { kind: "doc", code: manifest.docs.home };
  }
  const doc = path.match(/^\/doc\/(.+)$/);
  if (doc) return { kind: "doc", code: decodeURIComponent(doc[1]) };
  if (path === "/list") return { kind: "views" };
  const term = parseTermRoute(path, query, manifest);
  if (term) return term;
  const manuscript = parseManuscriptRoute(path); // checked against the published works by the page (ADR-023)
  if (manuscript) return manuscript;
  const page = path.match(/^\/page\/([^/]+)(?:\/([^/]+))?$/);
  if (page) return pageRoute(manifest, decodeURIComponent(page[1]), page[2] ? decodeURIComponent(page[2]) : null);
  const graph = path.match(/^\/graph\/([^/]+)$/);
  if (graph) return { kind: "graph", name: graphNamed(manifest, decodeURIComponent(graph[1])).name };
  const named = path === "/literature" ? "LIT" : path.match(/^\/list\/([^/]+)$/)?.[1];
  if (!named) throw new Error(`route \`${path}\` is not one this site serves`);
  const view = viewNamed(manifest, decodeURIComponent(named));
  const q = new URLSearchParams(query);
  const sort = q.get("sort") ?? (view.sorts.includes("number") ? "number" : view.sorts[0]); // listHref leaves number out
  if (!view.sorts.includes(sort)) throw new Error(`sort \`${sort}\` is not one view \`${view.name}\` declares: ${view.sorts.join(", ")}`);
  const dir = q.get("dir") ?? "asc";
  if (dir !== "asc" && dir !== "desc") throw new Error(`direction \`${dir}\` is neither asc nor desc`);
  const rawPage = q.get("page") ?? "1";
  if (!/^\d+$/.test(rawPage) || Number(rawPage) < 1) throw new Error(`page \`${rawPage}\` is not a positive whole number`);
  const filters = [...q.keys()].filter((k) => !LIST_KEYS.has(k));
  for (const k of filters) {
    if (!view.filters.some((f) => f.field === k)) {
      throw new Error(`\`${k}\` is not a filter of view \`${view.name}\`${view.filters.length ? `; its filters are ${view.filters.map((f) => f.field).join(", ")}` : ""}`);
    }
  }
  if (filters.length > 1) throw new Error(`one filter at a time: each is its own ranked copy, and ${filters.join(" and ")} were asked for`);
  const filter = filters.length ? { field: filters[0], value: q.get(filters[0]) } : null;
  return { kind: "list", view: view.name, sort, dir, page: Number(rawPage), filter };
}

/** The route for a list state with `patch` applied, leaving defaults out. */
export function listHref(state, patch = {}) {
  const next = { ...state, ...patch };
  const q = new URLSearchParams();
  if (next.sort !== "number") q.set("sort", next.sort);
  if (next.dir !== "asc") q.set("dir", next.dir);
  if (next.page !== 1) q.set("page", String(next.page));
  if (next.filter) q.set(next.filter.field, next.filter.value);
  const s = q.toString();
  return `#/list/${encodeURIComponent(next.view)}${s ? `?${s}` : ""}`;
}

/**
 * One page of a view: a rank range of the copy in that sort, read from the
 * one or two shards holding it. A filtered page reads the copy ranked by
 * the filter's field first, from its value's first rank on. A descending
 * page is the ascending ranks read from the end.
 */
export function listQuery(state, manifest) {
  const view = viewNamed(manifest, state.view);
  let first = 0;
  let total = view.n;
  if (state.filter) {
    const f = view.filters.find((x) => x.field === state.filter.field);
    const v = f.values.find((x) => x.value === state.filter.value);
    if (!v) throw new Error(`${f.label} \`${state.filter.value}\` has no documents in view \`${view.name}\`; it has ${f.values.map((x) => x.value).join(", ")}`);
    [first, total] = [v.offset, v.n];
  }
  if (!total) return { files: [], sql: null, total: 0, pages: 1 };
  const size = manifest.pageSize;
  const pages = Math.ceil(total / size);
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);
  let lo = (state.page - 1) * size;
  let hi = Math.min(lo + size, total) - 1;
  if (state.dir === "desc") [lo, hi] = [total - 1 - hi, total - 1 - lo];
  [lo, hi] = [first + lo, first + hi];
  const copy = state.filter ? `by-${state.filter.field}-${state.sort}` : `by-${state.sort}`;
  const files = [];
  for (let k = Math.floor(lo / manifest.shardRows); k <= Math.floor(hi / manifest.shardRows); k++) {
    files.push(`view.${view.name}.${copy}.${k}.parquet`);
  }
  const cols = [...new Set(["number", "code", ...view.columns.map((c) => c.name)])].map(ident).join(", ");
  const sql = `SELECT ${cols} FROM read_parquet([${files.map(literal).join(", ")}])`
    + ` WHERE ${ident("rank")} BETWEEN ${lo} AND ${hi} ORDER BY ${ident("rank")} ${state.dir.toUpperCase()}`;
  return { files, sql, total, pages };
}

export function docQuery(code, manifest) {
  const file = `documents.${shardOf(code, manifest.documentShards)}.parquet`;
  return { files: [file], sql: `SELECT * FROM '${file}' WHERE ${ident("code")} = ${literal(code)}` };
}

export function linksQuery(code, manifest) {
  const file = `links.${shardOf(code, manifest.documentShards)}.parquet`;
  return {
    files: [file],
    sql: `SELECT ${["dir", "relation", "reading", "label", "other", "other_title"].map(ident).join(", ")} FROM '${file}'`
      + ` WHERE ${ident("doc")} = ${literal(code)} ORDER BY ${ident("dir")} DESC, ${ident("reading")}, ${ident("relation")}, ${ident("other")}`,
  };
}

/**
 * The colour `how`'s palette gives `value`: the one the build assigned it, as it does each value the record
 * declares (mantle/palettes.py), else one picked by the value alone. Undefined with no palette.
 */
export function paletteColor(how, value) {
  const v = String(value);
  if (how.assigned && Object.hasOwn(how.assigned, v)) return how.assigned[v];
  return how.palette?.length ? how.palette[fnv1a(v) % how.palette.length] : undefined;
}

// How a field's values look, as the site's views.yaml configures it (ADR-016): null
// unless the field displays as pills, else the word to show and its colour. A value no
// rule coloured takes a palette's (paletteColor), so a value added later needs no configuration. mantle gives none a meaning.
// `value` is kept when a label replaces it.
export function pillOf(view, field, value) {
  const how = view?.display?.[field];
  if (how?.as !== "pill" || value === null || value === undefined || value === "") return null;
  const v = String(value);
  const style = how.values?.[v] ?? {};
  const color = style.color ?? paletteColor(how, v);
  return { text: style.label ?? v, ...(color ? { color } : {}), ...(style.label && style.label !== v ? { value: v } : {}) };
}

// pillOf for each value of a field that may hold several: null when the field isn't pills.
export function pillsOf(view, field, value) {
  if (view?.display?.[field]?.as !== "pill") return null;
  return (Array.isArray(value) ? value : [value]).map((v) => pillOf(view, field, v)).filter(Boolean);
}

/**
 * A list cell's values, each with where it leads (ADR-022): a value of a field with a term index
 * leads to its term page; one the view filters on, to the list filtered to it; another, nowhere.
 * A many-valued cell is joined ", " in the data, so it is split. Null for a column whose values
 * are no vocabulary's: free text leads nowhere.
 */
export function cellValues(view, column, value, manifest) {
  if (!column.vocabulary) return null;
  if (value === null || value === undefined || value === "") return [];
  const values = column.many ? String(value).split(", ") : [String(value)];
  const indexed = (manifest.terms ?? []).some((t) => t.field === column.name);
  const filtered = (view.filters ?? []).some((f) => f.field === column.name);
  return values.map((v) => ({
    value: v,
    href: indexed ? termHref({ field: column.name, value: v })
      : filtered ? listHref({ view: view.name, sort: "number", dir: "asc", page: 1, filter: { field: column.name, value: v } })
        : null,
  }));
}

// The document page's layout (ADR-017): the fields the site binds to the header line, in
// its order, and the facts, every other field the document carries but those it hides.
// Only the document's identity (title, number, code) is the page's own; every field
// name here comes from views.yaml.
const IDENTITY = new Set(["title", "number", "code"]);
// The document's scheme leads its fields: the export keeps it apart from the frontmatter,
// and the layout places or hides it like any other.
export function docLayout(view, frontmatter, scheme) {
  const fields = { ...(scheme ? { scheme } : {}), ...frontmatter };
  const header = view?.document?.header ?? [];
  const hidden = new Set([...IDENTITY, ...header, ...(view?.document?.hide ?? [])]);
  return {
    header: header.filter((k) => fields[k] !== undefined && fields[k] !== null && fields[k] !== "")
      .map((k) => [k, fields[k]]),
    facts: Object.entries(fields).filter(([k]) => !hidden.has(k)),
  };
}

// The record's own name for the site (luria's site.title), or mantle's.
export const siteTitle = (manifest) => manifest?.site?.title || "mantle";
/** The tab's title; the front page's is the site's own. */
export const pageTitle = (title, manifest) => (title ? `${title} · ` : "") + siteTitle(manifest);

/** That place with what to call it, {href, label, path}, or null. */
export const sourceOf = (path, manifest) => {
  const href = sourceHref(path, manifest);
  return href && { href, label: manifest.repository.label, path };
};

/** Where the repository shows the file at `path` (views.yaml `repository`), or null when it has nowhere or there is no file. */
export const sourceHref = (path, manifest) => (path && manifest.repository ? manifest.repository.source + path.split("/").map(encodeURIComponent).join("/") : null);
