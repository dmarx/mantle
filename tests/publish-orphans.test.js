// tests/publish-orphans.test.js
// A value-page binding owns its directory: a page there it did not write is swept (or, under --check,
// reported), and nothing outside that directory, or of another kind of binding, is touched.
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { orphans } from "../scripts/publish.mjs";

describe("orphans", () => {
  const root = mkdtempSync(join(tmpdir(), "publish-"));
  mkdirSync(join(root, "docs/decisions/tags"), { recursive: true });
  for (const f of ["ci.md", "retired.md", "notes.txt"]) writeFileSync(join(root, "docs/decisions/tags", f), "x");
  writeFileSync(join(root, "docs/decisions/README.md"), "x");
  const binding = { name: "adr-tags", layout: "value-page", output: "docs/decisions/tags/{term}.md" };

  it("names the markdown pages the binding did not write", () => {
    expect(orphans(root, binding, ["docs/decisions/tags/ci.md"])).toEqual(["docs/decisions/tags/retired.md"]);
  });

  it("leaves a composition's or an index's neighbours alone, and a directory not yet written", () => {
    expect(orphans(root, { ...binding, layout: "scheme-index", output: "docs/decisions/README.md" }, [])).toEqual([]);
    expect(orphans(root, { ...binding, output: "docs/decisions/status/{term}.md" }, [])).toEqual([]);
  });

  it("sweeps a composition per term's directory too, sparing what another binding writes there", () => {
    mkdirSync(join(root, "docs/briefs"), { recursive: true });
    for (const f of ["README.md", "kept.md", "retired.md"]) writeFileSync(join(root, "docs/briefs", f), "x");
    const briefs = { name: "briefs", layout: "composition", each: "briefs", output: "docs/briefs/{term}.md" };
    expect(orphans(root, briefs, ["docs/briefs/kept.md", "docs/briefs/README.md"])).toEqual(["docs/briefs/retired.md"]);
    expect(orphans(root, { ...briefs, each: undefined, output: "docs/briefs/README.md" }, [])).toEqual([]);
  });
});

describe("termsRows", () => {
  it("is a row per term, in declared order, with its defining document when it has one", async () => {
    const { termsRows } = await import("../scripts/publish.mjs");
    expect(termsRows({ m: [{ value: "a", label: "A" }, { value: "b", label: "B", blurb: "bee", code: "X-1" }] })).toEqual([
      { vocabulary: "m", position: 0, value: "a", label: "A", blurb: "", code: null },
      { vocabulary: "m", position: 1, value: "b", label: "B", blurb: "bee", code: "X-1" }]);
  });
});
