// experiments/duckdb-views/tests/view.test.js
import { describe, expect, it } from "vitest";
import { keysQuery, rowsQuery, countQuery, parseState, LITERATURE } from "../src/core/view.js";

describe("parseState", () => {
  it("defaults to the view's first sort column, ascending, page 1", () => {
    expect(parseState("", LITERATURE)).toEqual({ sort: "number", dir: "asc", page: 1, status: "" });
  });

  it("reads sort, direction, page and status from the hash query", () => {
    expect(parseState("#?sort=title&dir=desc&page=3&status=Active", LITERATURE))
      .toEqual({ sort: "title", dir: "desc", page: 3, status: "Active" });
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

describe("filters and counts", () => {
  it("quotes a status filter as a literal, so a quote in it cannot end the string", () => {
    const sql = keysQuery(LITERATURE, { sort: "number", dir: "asc", page: 1, status: "O'Brien" });
    expect(sql).toContain("WHERE \"status\" = 'O''Brien'");
  });

  it("fetches every declared column for the page's rows", () => {
    const sql = rowsQuery(LITERATURE, [1, 2]);
    for (const c of LITERATURE.columns) expect(sql).toContain(`"${c.name}"`);
  });

  it("counts with the same filter the page uses", () => {
    expect(countQuery(LITERATURE, { status: "Active" })).toBe(
      `SELECT count(*) AS n FROM '${LITERATURE.index}' WHERE "status" = 'Active'`);
    expect(countQuery(LITERATURE, { status: "" })).toBe(
      `SELECT count(*) AS n FROM '${LITERATURE.index}'`);
  });
});

describe("two-phase page", () => {
  it("finds the page's keys reading only the sort column and the key", () => {
    const sql = keysQuery(LITERATURE, { sort: "title", dir: "asc", page: 3, status: "" });
    expect(sql).toBe(`SELECT "number" FROM '${LITERATURE.index}' ORDER BY "title" ASC NULLS LAST, "number" ASC LIMIT 50 OFFSET 100`);
  });

  it("selects the key alone when the view is sorted by its key", () => {
    const sql = keysQuery(LITERATURE, { sort: "number", dir: "desc", page: 1, status: "Active" });
    expect(sql).toBe(`SELECT "number" FROM '${LITERATURE.index}' WHERE "status" = 'Active' ORDER BY "number" DESC NULLS LAST, "number" ASC LIMIT 50 OFFSET 0`);
  });

  it("fetches each row by its own key, so row-group statistics prune each lookup to one group", () => {
    const sql = rowsQuery(LITERATURE, [12, 7, 30]);
    expect(sql.split(" UNION ALL ")).toHaveLength(3);
    for (const k of [12, 7, 30]) expect(sql).toContain(`WHERE "number" = ${k}`);
  });

  it("refuses a key that is not a number rather than splice it into SQL", () => {
    expect(() => rowsQuery(LITERATURE, [1, "2; DROP"])).toThrow(/key/);
  });

  it("asks for nothing when the page has no keys", () => {
    expect(rowsQuery(LITERATURE, [])).toBeNull();
  });
});

describe("the index file", () => {
  it("holds every column a page sorts or filters by, and the key", () => {
    const needed = new Set([LITERATURE.key, "status",
      ...LITERATURE.columns.filter((c) => c.sortable).map((c) => c.name)]);
    expect(new Set(LITERATURE.indexColumns)).toEqual(needed);
  });

  it("is where the rows are not: the full row comes from the main file", () => {
    expect(rowsQuery(LITERATURE, [1])).toContain(`FROM '${LITERATURE.file}'`);
  });
});
