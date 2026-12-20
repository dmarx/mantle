// experiments/duckdb-views/tests/precomputed.test.js
import { describe, expect, it } from "vitest";
import { assemble, filterSlug, pagePlan, pick, rowsPlan } from "../src/core/precomputed.js";

const manifest = {
  pageSize: 3,
  sorts: ["number", "title"],
  filters: { all: { label: "All", count: 8 }, active: { label: "Active", count: 2 } },
};
const state = (patch) => ({ sort: "number", dir: "asc", page: 1, status: "", ...patch });

describe("pagePlan", () => {
  it("reads one stored page for an ascending page", () => {
    expect(pagePlan(manifest, state({ page: 2 }))).toEqual({
      files: ["pages/all/number/2.json"], skip: 0, take: 3, reverse: false, total: 8, pages: 3,
    });
  });

  it("serves a short last page", () => {
    expect(pagePlan(manifest, state({ page: 3 }))).toMatchObject({
      files: ["pages/all/number/3.json"], skip: 0, take: 2,
    });
  });

  it("reads a descending page from the end of the ascending pages, in at most two files", () => {
    // Descending page 1 holds ascending rows 6..8 (1-based): the tail of
    // stored page 2 and all of stored page 3.
    expect(pagePlan(manifest, state({ dir: "desc" }))).toEqual({
      files: ["pages/all/number/2.json", "pages/all/number/3.json"], skip: 2, take: 3, reverse: true, total: 8, pages: 3,
    });
    // Descending page 3 holds ascending rows 1..2.
    expect(pagePlan(manifest, state({ dir: "desc", page: 3 }))).toMatchObject({
      files: ["pages/all/number/1.json"], skip: 0, take: 2, reverse: true,
    });
  });

  it("reads a filter's own pages", () => {
    expect(pagePlan(manifest, state({ status: "Active", sort: "title" }))).toMatchObject({
      files: ["pages/active/title/1.json"], total: 2, pages: 1,
    });
  });

  it("refuses a sort or filter the build did not write, by name", () => {
    expect(() => pagePlan(manifest, state({ sort: "published" }))).toThrow(/sort `published`/);
    expect(() => pagePlan(manifest, state({ status: "Rejected" }))).toThrow(/status `Rejected`/);
  });

  it("refuses a page past the last", () => {
    expect(() => pagePlan(manifest, state({ page: 4 }))).toThrow(/past the last page, 3/);
  });

  it("has one empty page for an empty filter", () => {
    const empty = { ...manifest, filters: { ...manifest.filters, none: { label: "None", count: 0 } } };
    expect(pagePlan(empty, state({ status: "None" }))).toMatchObject({ files: [], take: 0, pages: 1 });
  });
});

describe("assemble", () => {
  it("joins the files' rows, skips, takes and reverses as planned", () => {
    const plan = { skip: 2, take: 3, reverse: true };
    expect(assemble(plan, [[1, 2, 3], [4, 5, 6], [7, 8]].slice(1))).toEqual([8, 7, 6]);
  });
});

describe("filterSlug", () => {
  it("is the path segment a status's pages live under", () => {
    expect(filterSlug("")).toBe("all");
    expect(filterSlug("Active")).toBe("active");
    expect(filterSlug("Not Yet Read")).toBe("not-yet-read");
  });
});

describe("rowsPlan", () => {
  const m = { ...manifest, key: "number" };

  it("names the key-order pages that hold rows at the given ordinals, each once", () => {
    expect(rowsPlan(m, [7, 0, 2, 3])).toEqual({
      files: ["pages/all/number/3.json", "pages/all/number/1.json", "pages/all/number/2.json"],
      picks: [[0, 1], [1, 0], [1, 2], [2, 0]],
    });
  });

  it("picks the rows back out in the ordinals' order", () => {
    const plan = rowsPlan(m, [4, 0]); // files: page 2, then page 1
    expect(pick(plan, [["d", "e", "f"], ["a", "b", "c"]])).toEqual(["e", "a"]);
  });

  it("refuses when the build wrote no pages in key order", () => {
    expect(() => rowsPlan({ ...m, sorts: ["title"] }, [0])).toThrow(/key `number`/);
  });

  it("refuses an ordinal past the last row, by value", () => {
    expect(() => rowsPlan(m, [8])).toThrow(/ordinal 8/);
  });
});
