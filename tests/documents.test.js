// tests/documents.test.js
import { describe, expect, it } from "vitest";
import { placements } from "../src/core/documents.js";

const binding = { name: "docs", layout: "documents", scheme: "DOC" };
const doc = (code, path) => ({ code, path: `record/docs.d/${code}.md`, frontmatter: path === undefined ? {} : { path } });

describe("placements", () => {
  it("writes each document where its `path` says, in code order", () => {
    expect(placements(binding, [doc("DOC-002", "docs/b.md"), doc("DOC-001", "README.md")])).toEqual([
      { code: "DOC-001", source: "record/docs.d/DOC-001.md", output: "README.md" },
      { code: "DOC-002", source: "record/docs.d/DOC-002.md", output: "docs/b.md" }]);
  });

  it("reads another field when the binding names one", () => {
    const d = { code: "DOC-1", path: "x", frontmatter: { file: "a.md" } };
    expect(placements({ ...binding, field: "file" }, [d])[0].output).toBe("a.md");
  });

  it("refuses by name a document with no file, one outside the record, and two on one file", () => {
    expect(() => placements(binding, [doc("DOC-1")])).toThrow(/DOC-1 names no file.*`path`/);
    expect(() => placements(binding, [doc("DOC-1", "../x.md")])).toThrow(/DOC-1 names no file/);
    expect(() => placements(binding, [doc("DOC-1", "x.txt")])).toThrow(/DOC-1 names no file/);
    expect(() => placements(binding, [doc("DOC-1", "a.md"), doc("DOC-2", "a.md")]))
      .toThrow("DOC-1 and DOC-2 are both written to a.md");
  });
});
