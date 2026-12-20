// experiments/duckdb-views/tests/search-route.test.js
import { describe, expect, it } from "vitest";
import { BOOST, parseSearch, searchHref, searchOptions } from "../src/core/search-route.js";

describe("search route", () => {
  it("reads a query and its options, with defaults", () => {
    expect(parseSearch("#/search")).toEqual({ engine: "blink8m", q: "", like: null, scheme: null, boost: false, near: null, hops: 2, page: 1 });
    expect(parseSearch("#/search?q=a%20b&scheme=LIT&boost=1&near=ADR-065&hops=1&page=3"))
      .toEqual({ engine: "blink8m", q: "a b", like: null, scheme: "LIT", boost: true, near: "ADR-065", hops: 1, page: 3 });
    expect(parseSearch("#/search?like=CLAIM-830").like).toBe("CLAIM-830");
    expect(parseSearch("#/search?engine=bm25&q=x").engine).toBe("bm25");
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
      .toEqual({ engine: "blink8m", q: "x", like: null, scheme: null, boost: BOOST, near: null, hops: 2, page: 2 });
    expect(searchOptions(parseSearch("#/search?engine=bm25&q=x")).engine).toBe("bm25");
  });
});
