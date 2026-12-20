// experiments/duckdb-views/src/core/plain.js
// A query row as plain values: DuckDB-WASM hands back Arrow lists and
// structs (a list's toJSON is its items, a struct's an object), and the
// graph layout reads arrays and objects. 64-bit integers become numbers.
export function plain(v) {
  if (typeof v === "bigint") return Number(v);
  if (v === null || typeof v !== "object" || typeof v.toJSON !== "function") return v;
  const j = v.toJSON();
  return Array.isArray(j) ? j.map(plain) : Object.fromEntries(Object.entries(j).map(([k, x]) => [k, plain(x)]));
}

export const plainRow = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, plain(v)]));
