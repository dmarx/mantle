// tests/manuscripts.test.js
import { describe, expect, it } from "vitest";
import { chapterOf, citations, manuscriptHref, parseManuscriptRoute } from "../src/core/manuscripts.js";

const INDEX = {
  field: "works",
  works: [
    { work: "alpha", label: "The Alpha Paper", blurb: "", chapters: [
      { slug: "00-intro", title: "Introduction", words: 10 }, { slug: "01-body", title: "Body", words: 20 },
      { slug: "02-end", title: "End", words: 5 }] },
    { work: "beta", label: "Beta", blurb: "", chapters: [{ slug: "01-only", title: "Only", words: 3 }] },
  ],
};

describe("manuscript routes", () => {
  it("round-trips a work's contents and a chapter", () => {
    expect(manuscriptHref({ work: "alpha" })).toBe("#/manuscript/alpha");
    expect(manuscriptHref({ work: "alpha", chapter: "01-body" })).toBe("#/manuscript/alpha/01-body");
    expect(parseManuscriptRoute("/manuscript/alpha")).toEqual({ kind: "manuscript", work: "alpha", chapter: null });
    expect(parseManuscriptRoute("/manuscript/alpha/01-body")).toEqual({ kind: "manuscript", work: "alpha", chapter: "01-body" });
    expect(parseManuscriptRoute("/list/ADR")).toBeNull();
  });
});

describe("chapterOf", () => {
  it("finds a chapter with the ones either side of it", () => {
    const at = chapterOf(INDEX, "alpha", "01-body");
    expect([at.work.label, at.chapter.title, at.prev.slug, at.next.slug]).toEqual(["The Alpha Paper", "Body", "00-intro", "02-end"]);
    expect(chapterOf(INDEX, "alpha", "00-intro").prev).toBeNull();
    expect(chapterOf(INDEX, "alpha", null).chapter).toBeNull();
  });

  it("refuses a work or a chapter the site does not publish, naming what it has", () => {
    expect(() => chapterOf(INDEX, "gamma", null)).toThrow("no manuscript `gamma` is published here; the manuscripts are alpha, beta");
    expect(() => chapterOf(INDEX, "alpha", "09-x")).toThrow("`alpha` has no chapter `09-x`; its chapters are 00-intro, 01-body, 02-end");
  });
});

describe("citations", () => {
  it("names each chapter a document is cited in, in reading order, with its mentions", () => {
    expect(citations(INDEX, [["beta", "01-only", 1], ["alpha", "02-end", 3], ["alpha", "00-intro", 1]])).toEqual([
      { work: "alpha", label: "The Alpha Paper", chapter: "00-intro", title: "Introduction", mentions: 1, href: "#/manuscript/alpha/00-intro" },
      { work: "alpha", label: "The Alpha Paper", chapter: "02-end", title: "End", mentions: 3, href: "#/manuscript/alpha/02-end" },
      { work: "beta", label: "Beta", chapter: "01-only", title: "Only", mentions: 1, href: "#/manuscript/beta/01-only" },
    ]);
  });

  it("skips a citation of a chapter the index no longer has", () => {
    expect(citations(INDEX, [["alpha", "07-gone", 2]])).toEqual([]);
  });
});
