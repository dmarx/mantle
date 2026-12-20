// experiments/duckdb-views/tests/view.test.js
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docQuery, fnv1a, linksQuery, listQuery, parseRoute, shardOf, LITERATURE } from "../src/core/view.js";

const VECTORS = JSON.parse(readFileSync(new URL("fnv1a-vectors.json", import.meta.url), "utf-8"));

// What make_data.py writes into manifest.json, shrunk: 120 works in shards
// of 100 ranks; the status-sorted copy holds Active (ranks 0..79) then
// Rejected (80..119).
const manifest = { pageSize: 50, shardRows: 100, documentShards: 4, statuses: [
  { status: "Active", n: 80, offset: 0 }, { status: "Rejected", n: 40, offset: 80 }] };

const list = (patch) => ({ kind: "list", sort: "number", dir: "asc", page: 1, status: "", ...patch });

describe("parseRoute", () => {
  it("defaults to the literature list, first sort, ascending, page 1", () => {
    expect(parseRoute("", LITERATURE)).toEqual(list());
    expect(parseRoute("#/literature", LITERATURE)).toEqual(list());
  });

  it("reads sort, direction, page and status from the list's query", () => {
    expect(parseRoute("#/literature?sort=title&dir=desc&page=3&status=Active", LITERATURE))
      .toEqual(list({ sort: "title", dir: "desc", page: 3, status: "Active" }));
  });

  it("reads a document page's code", () => {
    expect(parseRoute("#/doc/LIT-001~3", LITERATURE)).toEqual({ kind: "doc", code: "LIT-001~3" });
    expect(parseRoute("#/doc/ADR%2D007", LITERATURE)).toEqual({ kind: "doc", code: "ADR-007" });
  });

  it("refuses a route it does not know, by name", () => {
    expect(() => parseRoute("#/nowhere", LITERATURE)).toThrow(/route `\/nowhere`/);
  });

  it("refuses a sort column the view does not declare, a bad direction, a bad page", () => {
    expect(() => parseRoute("#/literature?sort=body", LITERATURE)).toThrow(/sort column `body`/);
    expect(() => parseRoute("#/literature?dir=sideways", LITERATURE)).toThrow(/direction/);
    expect(() => parseRoute("#/literature?page=0", LITERATURE)).toThrow(/page/);
  });
});

describe("shards", () => {
  it("hashes a code with 32-bit FNV-1a over its UTF-8 bytes, as make_data.py does", () => {
    // The same vectors are checked against make_data.py's fnv1a by
    // tests/test_make_data.py, so the two cannot drift apart.
    for (const [text, hash] of Object.entries(VECTORS)) expect(fnv1a(text)).toBe(hash);
  });

  it("puts a code in the shard its hash names", () => {
    expect(shardOf("a", 4)).toBe(0xe40c292c % 4);
  });
});

describe("listQuery", () => {
  const cols = `"number", "code", "title", "summary", "status", "published"`;

  it("reads an ascending page as a rank range of the shard holding it", () => {
    expect(listQuery(LITERATURE, list({ sort: "title" }), manifest)).toMatchObject({
      files: ["literature.by-title.0.parquet"],
      sql: `SELECT ${cols} FROM read_parquet(['literature.by-title.0.parquet']) WHERE "rank" BETWEEN 0 AND 49 ORDER BY "rank" ASC`,
    });
  });

  it("reads across two shards when a page straddles them", () => {
    // Descending page 1 of 120 is ranks 119..70: shards 1 and 0.
    const q = listQuery(LITERATURE, list({ dir: "desc" }), manifest);
    expect(q.files).toEqual(["literature.by-number.0.parquet", "literature.by-number.1.parquet"]);
    expect(q.sql).toContain(`WHERE "rank" BETWEEN 70 AND 119 ORDER BY "rank" DESC`);
  });

  it("stops at the last rank on a short last page", () => {
    expect(listQuery(LITERATURE, list({ page: 3 }), manifest).sql).toContain(`BETWEEN 100 AND 119`);
  });

  it("reads a filtered page from the status-sorted copy, offset to the status's first rank", () => {
    const q = listQuery(LITERATURE, list({ status: "Rejected" }), manifest);
    expect(q.files).toEqual(["literature.by-status-number.0.parquet", "literature.by-status-number.1.parquet"]);
    expect(q.sql).toContain(`WHERE "rank" BETWEEN 80 AND 119 ORDER BY "rank" ASC`);
  });

  it("refuses a status the manifest does not count, and a page past the last", () => {
    expect(() => listQuery(LITERATURE, list({ status: "Nope" }), manifest)).toThrow(/status `Nope`/);
    expect(() => listQuery(LITERATURE, list({ page: 4 }), manifest)).toThrow(/past the last page, 3/);
  });
});

describe("document page", () => {
  it("looks a document up by code in its shard, quoting the code as a literal", () => {
    const k = shardOf("O'X-1", 4);
    expect(docQuery(LITERATURE, "O'X-1", manifest)).toEqual({
      files: [`documents.${k}.parquet`],
      sql: `SELECT * FROM 'documents.${k}.parquet' WHERE "code" = 'O''X-1'`,
    });
  });

  it("reads its links, both directions, from the same shard number", () => {
    const k = shardOf("LIT-001", 4);
    expect(linksQuery(LITERATURE, "LIT-001", manifest)).toEqual({
      files: [`links.${k}.parquet`],
      sql: `SELECT "dir", "relation", "other", "other_title" FROM 'links.${k}.parquet' WHERE "doc" = 'LIT-001' ORDER BY "dir" DESC, "relation", "other"`,
    });
  });
});
