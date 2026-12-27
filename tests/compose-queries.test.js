// tests/compose-queries.test.js
import { describe, expect, it } from "vitest";
import { documentsList, generatedList } from "../src/core/compose-queries.js";

describe("documentsList", () => {
  it("lists each document as a link and its title, in the order given", () => {
    const link = (c) => `record/principles.d/${c}.md`;
    expect(documentsList([{ code: "DP-001", title: "One" }, { code: "DP-002", title: "Two" }], link))
      .toBe("- [DP-001](record/principles.d/DP-001.md): One\n- [DP-002](record/principles.d/DP-002.md): Two");
  });
});

describe("generatedList", () => {
  it("names a documents binding by its scheme, since each document names its own file", () => {
    const gen = { schemes: [], journals: [], chains: [], views: [], paths: { record: "r.md", configuration: "c.md" } };
    expect(generatedList(gen, [{ name: "docs", layout: "documents", scheme: "DOC", field: "path" }]).split("\n")[0])
      .toBe("- the DOC documents mantle writes (`docs`), each to the file its `path` names");
  });

  it("names no status reports where luria writes none (luria 3.0)", () => {
    const gen = { schemes: [], journals: [], chains: [], views: [],
      paths: { reports: "", record: "docs/record.md", configuration: "docs/configuration.md" } };
    expect(generatedList(gen)).toBe(
      "- the record description: `docs/record.md`\n- the configuration reference: `docs/configuration.md`");
  });

  it("names what luria writes, in the order and words of luria's bootloader template, and then the files mantle writes", () => {
    const gen = {
      schemes: [{ prefix: "ADR", title: "Decisions", dir: "record/decisions.d", output: "docs/decisions", render: "index" },
        { prefix: "DP", title: "Design principles", dir: "record/principles.d", output: "docs/design-principles.md", render: "document" },
        { prefix: "SEC", title: "Passages", dir: "record/passages.d", output: "", render: "index" }],
      journals: [{ name: "devlog", title: "Development log", output: "docs/devlog" }],
      chains: [{ name: "lines", title: "Lines", output: "docs/lines.md" }],
      views: [{ name: "bootloader", output: "CLAUDE.md" }],
      paths: { reports: "docs/reports", record: "docs/record.md", configuration: "docs/configuration.md" },
    };
    expect(generatedList(gen, [{ name: "agents", output: "AGENTS.md" }])).toBe([
      "- the Decisions index and its per-value pages: `docs/decisions`",
      "- the Design principles document: `docs/design-principles.md`",
      "- the Passages index: `record/passages.d/README.md`",
      "- the Development log books: `docs/devlog`",
      "- the Lines chain page: `docs/lines.md`",
      "- the `bootloader` view: `CLAUDE.md`",
      "- the `agents` file mantle writes: `AGENTS.md`",
      "- the status reports: `docs/reports`",
      "- the record description: `docs/record.md`",
      "- the configuration reference: `docs/configuration.md`",
    ].join("\n"));
  });

  it("names nothing luria 3.0 no longer writes, and nothing twice", () => {
    // luria 3.0: a scheme it renders no page for says so (`render: ""`), a chain has no page, and a journal's
    // books are this publication's when a binding covers them (luria ADR-171).
    const gen = {
      schemes: [{ prefix: "ADR", title: "Decisions", dir: "record/decisions.d", output: null, render: "" },
        { prefix: "DP", title: "Design principles", dir: "record/principles.d", output: "docs/design-principles.md", render: "document" }],
      journals: [{ name: "devlog", title: "Development log", output: "docs/devlog" },
        { name: "notes", title: "Notes", output: "docs/notes" }],
      chains: [{ name: "lines", title: "Lines", output: "" }],
      views: [],
      paths: { reports: "docs/reports", record: "docs/record.md", configuration: "docs/configuration.md" },
    };
    const files = [{ name: "adr-index", output: "docs/decisions/README.md" }, { name: "devlog-books", output: "docs/devlog" }];
    expect(generatedList(gen, files)).toBe([
      "- the Design principles document: `docs/design-principles.md`",
      "- the Notes books: `docs/notes`",
      "- the `adr-index` file mantle writes: `docs/decisions/README.md`",
      "- the `devlog-books` file mantle writes: `docs/devlog`",
      "- the status reports: `docs/reports`",
      "- the record description: `docs/record.md`",
      "- the configuration reference: `docs/configuration.md`",
    ].join("\n"));
  });

  it("names a page a binding writes once, as the binding, in the page's own words (luria ADR-180)", () => {
    const gen = {
      schemes: [{ prefix: "DP", title: "Design principles", dir: "record/principles.d", output: "docs/design-principles.md", render: "document" },
        { prefix: "VP", title: "", dir: "record/values.d", output: "docs/values.md", render: "document" }],
      journals: [], chains: [], views: [],
      paths: { reports: "", record: "docs/record.md", configuration: "docs/configuration.md" },
    };
    const files = [
      // A scheme-document binding carries its scheme resolved, as publication.py hands it over.
      { name: "dp-document", layout: "scheme-document", scheme: { prefix: "DP", dir: "record/principles.d" },
        output: "docs/design-principles.md" },
      { name: "vp-document", layout: "scheme-document", scheme: { prefix: "VP", dir: "record/values.d" },
        output: "docs/values.md" },
      { name: "record", layout: "record-description", output: "docs/record.md" },
      { name: "configuration", layout: "configuration-reference", output: "docs/configuration.md" },
    ];
    expect(generatedList(gen, files)).toBe([
      "- the Design principles document mantle writes (`dp-document`): `docs/design-principles.md`",
      "- the VP document mantle writes (`vp-document`): `docs/values.md`",
      "- the record description mantle writes (`record`): `docs/record.md`",
      "- the configuration reference mantle writes (`configuration`): `docs/configuration.md`",
    ].join("\n"));
  });
});
