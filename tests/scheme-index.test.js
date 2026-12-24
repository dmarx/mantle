// tests/scheme-index.test.js
// A scheme's index page, as luria's `adr_index.render_index` writes it: the stub's prose, the
// grouped fields' blocks where it says {categories}, and the status legend and table at {table}.
import { describe, expect, it } from "vitest";

import { schemeIndex } from "../src/core/scheme-index.js";

const tags = { name: "tags", closed: false, default: null, many: true,
  values: [{ value: "record", label: "The record", blurb: "the layers" }, { value: "empty", label: "Empty", blurb: "" }] };
const status = { name: "status", closed: true, default: null, many: false,
  values: [{ value: "Active", label: "Active", blurb: "in force" }, { value: "Proposed", label: "Proposed", blurb: "" }] };
const binding = {
  name: "adr-index", layout: "scheme-index", output: "docs/decisions/README.md",
  scheme: { prefix: "ADR", dir: "record/decisions.d", index: "docs/decisions/README.md", successor: "superseded_by",
    axis: "tags", legend: [{ value: "Active", label: "Active", blurb: "in force" }, { value: "Proposed", label: "Proposed", blurb: "" }] },
  fields: [tags, status],
  valuePages: { tags: "docs/decisions/tags/{term}.md" },
};
const doc = (code, fm) => ({ code, title: `T ${code}`, path: `record/decisions.d/${code}.md`, frontmatter: fm });
const docs = [doc("ADR-001", { tags: ["record"], status: "Active" }), doc("ADR-002", { tags: ["record", "ci"], status: "Proposed" }),
  doc("ADR-tmpab12c", { tags: ["ci"], status: "Proposed" })];
const STUB = "# Decisions\n\nProse.\n\n<!-- GENERATED below this line -->\n\n{categories}\n\n{table}\n";

describe("schemeIndex", () => {
  const text = schemeIndex(binding, docs, STUB);
  it("keeps the stub's prose and fills its placeholders", () => {
    expect(text.startsWith("# Decisions\n\nProse.\n\n<!-- GENERATED below this line -->\n\n**[The record]")).toBe(true);
  });

  it("lists the axis's documents under each value, linked to its page, a temporary one by its tail", () => {
    expect(text).toContain("**[The record](tags/record.md)** (2) — the layers:\n"
      + "[001](../../record/decisions.d/ADR-001.md) · [002](../../record/decisions.d/ADR-002.md)");
    expect(text).toContain("**[Empty](tags/empty.md)** (0).");
    expect(text).toContain("**[ci](tags/ci.md)** (2):\n[002](../../record/decisions.d/ADR-002.md) · "
      + "[tmpab12c](../../record/decisions.d/ADR-tmpab12c.md)");
  });

  it("counts every other field's values as chips, unlinked where no page is written", () => {
    expect(text).toContain("\n\n**By status:** Active (1) · Proposed (2)\n\n");
  });

  it("explains the declared statuses above the table, the blurb sentence-cased", () => {
    expect(text).toContain("What the status column means in this scheme — the words are luria's, the meanings are this project's.\n\n"
      + "| Status | | Means |\n|---|---|---|\n| `Active` | Active | In force |\n| `Proposed` | Proposed |  |\n\n"
      + "| # | Title | Summary | Status |\n|---|---|---|---|\n| [ADR-001](../../record/decisions.d/ADR-001.md) | T ADR-001 |  | Active |");
    expect(text.endsWith("| Proposed |\n\n")).toBe(true);
  });

  it("writes luria's default page when the scheme has no stub", () => {
    const out = schemeIndex({ ...binding, scheme: { ...binding.scheme, prefix: "RFC", legend: [] } }, docs, null);
    expect(out.startsWith("# RFC documents\n\n<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->\n\n")).toBe(true);
    expect(out).not.toContain("What the status column means");
  });

  it("writes a summary holding `$&` as written, not as a replacement pattern", () => {
    const out = schemeIndex(binding, [doc("ADR-001", { tags: ["record"], status: "Active", summary: "costs $& and $1" })], STUB);
    expect(out).toContain("| costs $& and $1 |");
  });

  it("marks a field's default among its chips", () => {
    const out = schemeIndex({ ...binding, fields: [tags, { ...status, default: "Active" }] }, docs, STUB);
    expect(out).toContain("**By status:** Active (1, the default)");
  });
});
