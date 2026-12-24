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
});
