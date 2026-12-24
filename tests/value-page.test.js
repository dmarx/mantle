// tests/value-page.test.js
// One page per value of a field, as luria's `luria:scheme-value.md.j2` view writes it
// (luria ADR-171: mantle writes it once its output matches luria's).
import { describe, expect, it } from "vitest";

import { escapeCell, valuePages } from "../src/core/value-page.js";

const binding = {
  name: "adr-tags", layout: "value-page", output: "docs/decisions/tags/{term}.md",
  scheme: { prefix: "ADR", dir: "record/decisions.d", index: "docs/decisions/README.md", successor: "superseded_by" },
  field: { name: "tags", label: "tags", closed: false, default: null, about: null, many: true,
    values: [{ value: "record", label: "The record", blurb: "what the layers hold" }, { value: "unused", label: "Unused", blurb: "" }] },
};
const doc = (n, fm) => ({ code: `ADR-00${n}`, title: `Decision ${n}`, path: `record/decisions.d/ADR-00${n}.md`, frontmatter: fm });
const docs = [
  doc(1, { tags: ["record"], status: "Active", summary: "Cites [ADR-002](ADR-002.md) | and a pipe.", version: 2 }),
  doc(2, { tags: ["record", "ci"], status: "Superseded", superseded_by: ["ADR-003"] }),
  doc(3, { tags: ["ci"], status: "Active", status_note: "kept by [ADR-001](ADR-001.md)" }),
];
const pages = valuePages(binding, docs);
const page = (v) => pages.find((p) => p.value === v);

describe("valuePages", () => {
  it("writes declared values in declared order, then an open field's other values sorted", () => {
    expect(pages.map((p) => [p.value, p.output])).toEqual([
      ["record", "docs/decisions/tags/record.md"], ["unused", "docs/decisions/tags/unused.md"],
      ["ci", "docs/decisions/tags/ci.md"]]);
  });

  it("heads the page with the value's label and blurb, its count, and the index", () => {
    expect(page("record").text.split("\n").slice(0, 7)).toEqual([
      "# ADRs with `tags` `record`", "", "**The record** — what the layers hold.", "",
      "2 of 3 decisions. Back to the [full index](../README.md).", "",
      "| # | Title | Summary | Status |"]);
    expect(page("ci").text).toContain("**ci**.\n");
  });

  it("writes each row as the index does: version, escaped and rebased summary, linked successor", () => {
    const rows = page("record").text.split("\n").filter((l) => l.startsWith("| [ADR"));
    expect(rows).toEqual([
      "| [ADR-001](../../../record/decisions.d/ADR-001.md) v2 | Decision 1 | Cites [ADR-002](../../../record/decisions.d/ADR-002.md) \\| and a pipe. | Active |",
      "| [ADR-002](../../../record/decisions.d/ADR-002.md) | Decision 2 |  | Superseded — by [ADR-003](../../../record/decisions.d/ADR-003.md) |"]);
    expect(page("record").text.endsWith("|\n")).toBe(true);
  });

  it("rebases a link in a status note, which is prose too", () => {
    expect(page("ci").text).toContain("| Active — kept by [ADR-001](../../../record/decisions.d/ADR-001.md) |");
  });

  it("writes a declared value nobody holds, with an empty table", () => {
    expect(page("unused").text).toContain("0 of 3 decisions.");
    // As luria writes it: the table head, the empty join, and the file's final newline.
    expect(page("unused").text.endsWith("|---|---|---|---|\n\n")).toBe(true);
  });

  it("reads an absent field as its default, and says so", () => {
    const b = { ...binding, field: { ...binding.field, closed: true, default: ["record"] } };
    const [rec] = valuePages(b, [doc(4, { status: "Active" })]);
    expect(rec.text).toContain("1 of 1 decisions — the default when `tags:` is absent.");
  });

  it("drops a closed field's undeclared value, which is the lint's to report", () => {
    const b = { ...binding, field: { ...binding.field, closed: true } };
    expect(valuePages(b, docs).map((p) => p.value)).toEqual(["record", "unused"]);
  });

  it("names the vocabulary above the value when it describes itself", () => {
    const b = { ...binding, field: { ...binding.field, about: { label: "Decision tags", blurb: "what a decision is about" } } };
    expect(valuePages(b, docs)[0].text).toContain("\n\n*Decision tags — what a decision is about*\n\n**The record**");
  });

  it("calls another scheme's documents by its prefix", () => {
    const b = { ...binding, scheme: { ...binding.scheme, prefix: "DP" } };
    expect(valuePages(b, docs)[0].text).toContain("2 of 3 DP documents.");
  });
});

describe("escapeCell", () => {
  it("escapes a pipe once, however it was written", () => {
    expect(escapeCell("a | b \\| c")).toBe("a \\| b \\| c");
  });
});
