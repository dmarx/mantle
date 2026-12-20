// experiments/duckdb-views/tests/view.test.js
import { describe, expect, it } from "vitest";
import { needsEngine, parseState, searchQuery, LITERATURE } from "../src/core/view.js";

const state = (patch) => ({ sort: "number", dir: "asc", page: 1, status: "", q: "gauge", ...patch });

describe("parseState", () => {
  it("defaults to the view's first sort column, ascending, page 1", () => {
    expect(parseState("", LITERATURE)).toEqual({ sort: "number", dir: "asc", page: 1, status: "", q: "" });
  });

  it("reads sort, direction, page and status from the hash query", () => {
    expect(parseState("#?sort=title&dir=desc&page=3&status=Active", LITERATURE))
      .toEqual({ sort: "title", dir: "desc", page: 3, status: "Active", q: "" });
  });

  it("reads a search from the hash and trims it", () => {
    expect(parseState("#?q=%20gauge%20", LITERATURE).q).toBe("gauge");
  });

  it("refuses a sort column the view does not declare, by name", () => {
    expect(() => parseState("#?sort=body", LITERATURE)).toThrow(/sort column `body`/);
  });

  it("refuses a direction other than asc or desc", () => {
    expect(() => parseState("#?dir=sideways", LITERATURE)).toThrow(/direction/);
  });

  it("refuses a page that is not a positive integer", () => {
    expect(() => parseState("#?page=0", LITERATURE)).toThrow(/page/);
    expect(() => parseState("#?page=two", LITERATURE)).toThrow(/page/);
  });
});

describe("needsEngine", () => {
  it("is true only for a search, the one state no precomputed page holds", () => {
    expect(needsEngine({ q: "gauge" })).toBe(true);
    expect(needsEngine({ q: "" })).toBe(false);
  });
});

describe("searchQuery", () => {
  it("asks the index for the page's ordinals and the match count, in one scan", () => {
    expect(searchQuery(LITERATURE, state({ sort: "title", page: 3 }))).toBe(
      `SELECT "ordinal", count(*) OVER () AS n FROM '${LITERATURE.index}'`
      + ` WHERE contains(lower("title"), lower('gauge'))`
      + ` ORDER BY "title" ASC NULLS LAST, "number" ASC LIMIT 50 OFFSET 100`);
  });

  it("orders descending as ascending reversed, nulls and ties included", () => {
    expect(searchQuery(LITERATURE, state({ dir: "desc" })))
      .toContain(`ORDER BY "number" DESC NULLS FIRST, "number" DESC`);
  });

  it("matches the title as literal text beside a status filter, quotes escaped", () => {
    expect(searchQuery(LITERATURE, state({ status: "O'Brien", q: "50%_x'" })))
      .toContain(`WHERE "status" = 'O''Brien' AND contains(lower("title"), lower('50%_x'''))`);
  });
});

describe("the index file", () => {
  it("holds every column a search sorts or filters by, the key, and the ordinal", () => {
    const needed = new Set([LITERATURE.key, "ordinal", "status",
      ...LITERATURE.columns.filter((c) => c.sortable).map((c) => c.name)]);
    expect(new Set(LITERATURE.indexColumns)).toEqual(needed);
  });
});
