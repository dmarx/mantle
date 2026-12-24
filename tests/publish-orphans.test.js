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
});
