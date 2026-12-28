// tests/hub.test.js
import { describe, expect, it } from "vitest";
import { hubCode, hubLinks } from "../src/core/hub.js";

const MANIFEST = {
  views: [{ name: "WORK", scheme: "WORK", title: "Works" }],
  terms: [
    { field: "works", title: "Works", values: [
      { value: "alpha", label: "The Alpha Paper", n: 4, code: "WORK-001" },
      { value: "beta", label: "Beta", n: 0, code: "WORK-002" }] },
    { field: "tags", title: "Topics", values: [{ value: "x", label: "X", n: 3 }] },
  ],
  publication: { pages: [
    { name: "works", title: "Works" },
    { name: "work", title: "Work map", each: "works", terms: [
      { value: "alpha", label: "The Alpha Paper", code: "WORK-001" }, { value: "beta", label: "Beta", code: "WORK-002" }] },
    { name: "method", title: "By method", each: "methods", terms: [{ value: "reading", label: "Reading" }] },
  ] },
};
const MANUSCRIPTS = { field: "works", works: [{ work: "alpha", label: "The Alpha Paper", chapters: [{ slug: "00-intro", title: "Intro", words: 9 }] }] };

describe("hubCode", () => {
  it("finds the defining document from each of a term's pages", () => {
    expect(hubCode({ kind: "doc", code: "WORK-001" }, MANIFEST)).toBe("WORK-001");
    expect(hubCode({ kind: "term", field: "works", value: "alpha" }, MANIFEST)).toBe("WORK-001");
    expect(hubCode({ kind: "page", name: "work", term: "beta" }, MANIFEST)).toBe("WORK-002");
    expect(hubCode({ kind: "manuscript", work: "alpha", chapter: null }, MANIFEST, MANUSCRIPTS)).toBe("WORK-001");
  });
  it("has none for a document that defines no term, a declared term, or a page that is not per term", () => {
    expect(hubCode({ kind: "doc", code: "CLAIM-1" }, MANIFEST)).toBeNull();
    expect(hubCode({ kind: "term", field: "tags", value: "x" }, MANIFEST)).toBeNull();
    expect(hubCode({ kind: "page", name: "works", term: null }, MANIFEST)).toBeNull();
    expect(hubCode({ kind: "page", name: "method", term: "reading" }, MANIFEST)).toBeNull();
    expect(hubCode({ kind: "list", view: "WORK" }, MANIFEST)).toBeNull();
  });
});

describe("hubLinks", () => {
  it("lists the reading first, then the document, each per-term page and the term's documents", () => {
    expect(hubLinks("WORK-001", MANIFEST, MANUSCRIPTS)).toEqual({
      label: "The Alpha Paper",
      links: [
        { kind: "read", label: "Read", href: "#/manuscript/alpha" },
        { kind: "doc", label: "WORK-001", href: "#/doc/WORK-001" },
        { kind: "page", label: "Work map", href: "#/page/work/alpha" },
        { kind: "term", label: "Works: 4 documents", href: "#/terms/works/alpha" },
      ],
    });
  });
  it("leaves out what does not exist: no chapters, no carriers, no manuscripts published", () => {
    expect(hubLinks("WORK-002", MANIFEST, MANUSCRIPTS).links.map((l) => l.kind)).toEqual(["doc", "page", "term"]);
    expect(hubLinks("WORK-002", MANIFEST, MANUSCRIPTS).links.at(-1).label).toBe("Works: no documents yet");
    expect(hubLinks("WORK-001", MANIFEST, null).links.map((l) => l.kind)).toEqual(["doc", "page", "term"]);
    expect(hubLinks("WORK-001", MANIFEST, { field: "line", works: MANUSCRIPTS.works }).links[0].kind).toBe("doc");
  });
  it("is null for a code that defines no term", () => {
    expect(hubLinks("CLAIM-1", MANIFEST, MANUSCRIPTS)).toBeNull();
  });
});
