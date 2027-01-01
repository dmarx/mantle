// tests/search-route.test.js
import { describe, expect, it } from "vitest";
import { BOOST, emptyReason, parseSearch, searchHref, searchOptions } from "../src/core/search-route.js";

describe("search route", () => {
  it("reads a query and its options, with defaults", () => {
    expect(parseSearch("#/search")).toEqual({ engine: "blink8m", q: "", like: null, boost: false, near: null, hops: 2, page: 1, filters: {} });
    expect(parseSearch("#/search?q=a%20b&scheme=LIT&boost=1&near=ADR-065&hops=1&page=3"))
      .toEqual({ engine: "blink8m", q: "a b", like: null, boost: true, near: "ADR-065", hops: 1, page: 3, filters: { scheme: ["LIT"] } });
    expect(parseSearch("#/search?like=CLAIM-830").like).toBe("CLAIM-830");
    expect(parseSearch("#/search?engine=bm25&q=x").engine).toBe("bm25");
  });

  it("reads several values of several filters, and writes them back", () => {
    const s = parseSearch("#/search?q=x&scheme=LIT&status=Active&scheme=NOTE&scheme=LIT&tags=");
    expect(s.filters).toEqual({ scheme: ["LIT", "NOTE"], status: ["Active"] });
    expect(parseSearch(searchHref(s))).toEqual(s);
    expect(searchHref(s, { filters: { tags: ["a, b"] } })).toBe("#/search?q=x&tags=a%2C+b");
    expect(searchOptions(s).filters).toEqual(s.filters);
  });

  it("refuses what it cannot mean", () => {
    expect(() => parseSearch("#/search?page=0")).toThrow(/page/);
    expect(() => parseSearch("#/search?hops=3")).toThrow(/hops/);
    expect(() => parseSearch("#/search?boost=yes")).toThrow(/boost/);
    expect(() => parseSearch("#/search?engine=grep")).toThrow(/engine `grep`/);
  });

  it("writes hrefs that read back, leaving defaults out", () => {
    const s = parseSearch("#/search?q=x&near=ADR-065");
    expect(searchHref(s, { page: 2 })).toBe("#/search?q=x&near=ADR-065&page=2");
    expect(parseSearch(searchHref(s, { boost: true, hops: 1 }))).toEqual({ ...s, boost: true, hops: 1 });
    expect(searchHref(parseSearch("#/search"), { q: "y" })).toBe("#/search?q=y");
    expect(searchHref(parseSearch("#/search"), { q: "y", engine: "bm25" })).toBe("#/search?engine=bm25&q=y");
  });

  it("turns a route into the search API's options", () => {
    expect(searchOptions(parseSearch("#/search?q=x&boost=1&page=2")))
      .toEqual({ engine: "blink8m", q: "x", like: null, filters: {}, boost: BOOST, near: null, hops: 2, page: 2 });
    expect(searchOptions(parseSearch("#/search?engine=bm25&q=x")).engine).toBe("bm25");
    expect(searchOptions(parseSearch("#/search?engine=hybrid&q=x")).engine).toBe("hybrid");
  });

  it("says why a search found nothing when the query is the reason, and only then", () => {
    const bm25 = parseSearch("#/search?engine=bm25&q=x");
    const blink = parseSearch("#/search?q=x");
    expect(emptyReason(bm25, { total: 0, ids: ["attach", "graph"] })).toBe("No document contains any of attach, graph (the query's terms, stemmed).");
    expect(emptyReason(bm25, { total: 0, ids: ["attach"] })).toBe("No document contains attach (the query's terms, stemmed).");
    expect(emptyReason(bm25, { total: 0, ids: [] })).toMatch(/no words of two or more/);
    expect(emptyReason(blink, { total: 0, ids: [] })).toMatch(/vocabulary/);
    expect(emptyReason(blink, { total: 0, ids: [5] })).toBe(""); // the filters, not the query, left nothing
    expect(emptyReason(blink, { total: 3, ids: [] })).toBe("");
    const hybrid = parseSearch("#/search?engine=hybrid&q=x");
    expect(emptyReason(hybrid, { total: 0, ids: [] })).toMatch(/neither/i);
    expect(emptyReason(hybrid, { total: 0, ids: [5, "attach"] })).toBe("");
    expect(emptyReason({ ...blink, like: "ADR-001" }, { total: 0, ids: [] })).toBe("");
  });
});
