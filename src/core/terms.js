// src/core/terms.js
// A term index's routes and queries (terms.py writes the data): `#/terms/<field>` lists a field's values,
// and `#/terms/<field>/<value>?page=N` pages through the documents carrying one, a rank range of the index's
// one ranked copy, as a filtered list page is. Anything undeclared is refused by name (mantle DP-007).

import { docQuery } from "./view.js"; // a cycle view.js also closes; both only call the other's functions later

const ident = (name) => `"${name.replaceAll('"', '""')}"`;
const literal = (text) => `'${String(text).replaceAll("'", "''")}'`;
export const TERM_COLUMNS = ["code", "title", "status", "summary"];

/** A term index by field, or a refusal that lists the ones there are. */
export function termIndexNamed(manifest, field) {
  const indexes = manifest.terms ?? [];
  const index = indexes.find((t) => t.field === field);
  if (!index) throw new Error(`no term index \`${field}\`; the record's are ${indexes.map((t) => t.field).join(", ") || "none"}`);
  return index;
}

/** The route of a `#/terms…` path, or null when the path is not one. */
export function parseTermRoute(path, query, manifest) {
  const m = path.match(/^\/terms\/([^/]+)(?:\/(.+))?$/);
  if (!m) return null;
  const field = termIndexNamed(manifest, decodeURIComponent(m[1])).field;
  if (m[2] === undefined) return { kind: "terms", field };
  const q = new URLSearchParams(query);
  for (const k of q.keys()) if (k !== "page") throw new Error(`\`${k}\` is not something a term's page takes; it takes page`);
  const raw = q.get("page") ?? "1";
  if (!/^\d+$/.test(raw) || Number(raw) < 1) throw new Error(`page \`${raw}\` is not a positive whole number`);
  return { kind: "term", field, value: decodeURIComponent(m[2]), page: Number(raw) };
}

/** The address of a field's index or, with a `value`, of that term's page.
 * @param {{field: string, value?: string, page?: number}} at */
export function termHref({ field, value, page = 1 }) {
  const base = `#/terms/${encodeURIComponent(field)}`;
  if (value === undefined || value === null) return base;
  return `${base}/${encodeURIComponent(value)}${page !== 1 ? `?page=${page}` : ""}`;
}

/** One page of a term's documents: its rank range, from the one or two shards holding it. */
export function termQuery(state, manifest) {
  const index = termIndexNamed(manifest, state.field);
  const v = index.values.find((x) => x.value === state.value);
  if (!v) throw new Error(`${index.title} \`${state.value}\` is not a term of this index; its terms are ${index.values.map((x) => x.value).join(", ")}`);
  if (!v.n) return { files: [], sql: null, total: 0, pages: 1 };
  const size = manifest.pageSize;
  const pages = Math.ceil(v.n / size);
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);
  const lo = v.offset + (state.page - 1) * size;
  const hi = v.offset + Math.min(state.page * size, v.n) - 1;
  const files = [];
  for (let k = Math.floor(lo / manifest.shardRows); k <= Math.floor(hi / manifest.shardRows); k++) {
    files.push(`terms.${index.field}.${k}.parquet`);
  }
  const sql = `SELECT ${["scheme", "number", ...TERM_COLUMNS].map(ident).join(", ")} FROM read_parquet([${files.map(literal).join(", ")}])`
    + ` WHERE ${ident("rank")} BETWEEN ${lo} AND ${hi} ORDER BY ${ident("rank")}`;
  return { files, sql, total: v.n, pages };
}

/** The terms a document defines, as a sourced vocabulary's term (LU-ADR-156), in every index that has it. */
export function termsDefinedBy(manifest, code) {
  return (manifest.terms ?? []).flatMap((t) => t.values.filter((v) => v.code === code)
    .map((v) => ({ field: t.field, title: t.title, value: v.value, label: v.label })));
}

/** The query for the document defining a term, when its vocabulary is sourced (LU-ADR-156); null when declared. */
export function definitionQuery({ field, value }, manifest) {
  const term = termIndexNamed(manifest, field).values.find((v) => v.value === value);
  return term?.code ? docQuery(term.code, manifest) : null;
}

/** A body without its opening top heading, which a term's page has already given. */
export function withoutTitle(markdown) {
  return markdown.replace(/^\s*# [^\n]*\n+/, "");
}
