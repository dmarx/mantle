// tests/terms.test.js
import { describe, expect, it } from "vitest";
import { definitionQuery, parseTermRoute, termHref, termIndexNamed, termQuery, termsDefinedBy, withoutTitle } from "../src/core/terms.js";

// What terms.py writes into manifest.json, shrunk: `tags` has 130 rows in
// shards of 100 ranks: ethics at ranks 0..119, logic 120..129, and a
// declared value nobody uses.
const TAGS = {
  field: "tags", title: "Topics", blurb: "What it is about.", n: 90, rows: 130, values: [
    { value: "ethics", label: "Ethics", blurb: "", n: 120, offset: 0 },
    { value: "logic", label: "Logic", blurb: "", n: 10, offset: 120 },
    { value: "unused", label: "Unused", blurb: "", n: 0, offset: null, code: "TOPIC-9" }],
};
const manifest = { pageSize: 50, shardRows: 100, documentShards: 4, terms: [TAGS] };

describe("parseTermRoute", () => {
  it("reads an index and a term's page", () => {
    expect(parseTermRoute("/terms/tags", "", manifest)).toEqual({ kind: "terms", field: "tags" });
    expect(parseTermRoute("/terms/tags/ethics", "page=2", manifest))
      .toEqual({ kind: "term", field: "tags", value: "ethics", page: 2 });
    expect(parseTermRoute("/terms/tags/a%20b", "", manifest)).toMatchObject({ value: "a b", page: 1 });
  });

  it("is not a term route otherwise", () => {
    expect(parseTermRoute("/list/LIT", "", manifest)).toBeNull();
  });

  it("refuses an index or a key it doesn't have, by name", () => {
    expect(() => parseTermRoute("/terms/line", "", manifest)).toThrow("no term index `line`; the record's are tags");
    expect(() => parseTermRoute("/terms/tags/ethics", "sort=title", manifest)).toThrow("`sort` is not something a term's page takes");
    expect(() => parseTermRoute("/terms/tags/ethics", "page=0", manifest)).toThrow("page `0`");
  });
});

describe("termIndexNamed", () => {
  it("says when the site has no term indexes", () => {
    expect(() => termIndexNamed({}, "tags")).toThrow("the record's are none");
  });
});

describe("termHref", () => {
  it("leaves page 1 out and encodes the value", () => {
    expect(termHref({ field: "tags" })).toBe("#/terms/tags");
    expect(termHref({ field: "tags", value: "a b", page: 1 })).toBe("#/terms/tags/a%20b");
    expect(termHref({ field: "tags", value: "ethics", page: 3 })).toBe("#/terms/tags/ethics?page=3");
  });
});

describe("termQuery", () => {
  it("reads a term's rank range from the shards holding it", () => {
    const q = termQuery({ field: "tags", value: "ethics", page: 2 }, manifest);
    expect(q).toMatchObject({ total: 120, pages: 3, files: ["terms.tags.0.parquet"] });
    expect(q.sql).toContain('"rank" BETWEEN 50 AND 99');
    const straddle = termQuery({ field: "tags", value: "ethics", page: 4 }, { ...manifest, pageSize: 30 });
    expect(straddle.files).toEqual(["terms.tags.0.parquet", "terms.tags.1.parquet"]);
    expect(straddle.sql).toContain('"rank" BETWEEN 90 AND 119');
    const last = termQuery({ field: "tags", value: "logic", page: 1 }, manifest);
    expect(last.files).toEqual(["terms.tags.1.parquet"]);
    expect(last.sql).toContain('"rank" BETWEEN 120 AND 129');
  });

  it("asks nothing for a declared term no document carries", () => {
    expect(termQuery({ field: "tags", value: "unused", page: 1 }, manifest)).toEqual({ files: [], sql: null, total: 0, pages: 1 });
  });

  it("refuses a value the index doesn't have, and a page past the end", () => {
    expect(() => termQuery({ field: "tags", value: "nope", page: 1 }, manifest)).toThrow("Topics `nope` is not a term of this index");
    expect(() => termQuery({ field: "tags", value: "logic", page: 2 }, manifest)).toThrow("past the last page, 1");
  });
});

describe("termsDefinedBy", () => {
  it("finds the terms a document defines, in a sourced vocabulary", () => {
    const also = { ...TAGS, field: "topics", title: "Topics again" };
    expect(termsDefinedBy({ terms: [TAGS, also] }, "TOPIC-9")).toEqual([
      { field: "tags", title: "Topics", value: "unused", label: "Unused" },
      { field: "topics", title: "Topics again", value: "unused", label: "Unused" }]);
  });

  it("finds none for any other document, or a site with no indexes", () => {
    expect(termsDefinedBy(manifest, "CLAIM-1")).toEqual([]);
    expect(termsDefinedBy({}, "TOPIC-9")).toEqual([]);
  });
});

describe("definitionQuery", () => {
  it("reads the document defining a sourced term, from its shard", () => {
    const q = definitionQuery({ field: "tags", value: "unused" }, manifest);
    expect(q.files).toHaveLength(1);
    expect(q.files[0]).toMatch(/^documents\.[0-3]\.parquet$/);
    expect(q.sql).toContain("'TOPIC-9'");
  });

  it("is null for a declared term, which its blurb defines", () => {
    expect(definitionQuery({ field: "tags", value: "ethics" }, manifest)).toBeNull();
  });
});

describe("withoutTitle", () => {
  it("drops a body's opening top heading, which the term's page has already", () => {
    expect(withoutTitle("\n# TAG-004: Architecture\n\nHow mantle is built.\n")).toBe("How mantle is built.\n");
  });

  it("leaves a body that opens otherwise", () => {
    expect(withoutTitle("How it is built.\n\n# Later\n")).toBe("How it is built.\n\n# Later\n");
    expect(withoutTitle("## A section\n")).toBe("## A section\n");
  });
});
