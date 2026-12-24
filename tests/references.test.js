// tests/references.test.js
import { describe, expect, it } from "vitest";
import { relativePath, rebase } from "../src/core/references.js";

const paths = new Map([["DP-001", "record/principles.d/DP-001.md"], ["ADR-013", "record/decisions.d/ADR-013.md"]]);
const frame = { source: "record/passages.d/SEC-001.md", output: "CLAUDE.md", paths };

describe("relativePath", () => {
  it("walks up and down between directories", () => {
    expect(relativePath("", "docs/x.md")).toBe("docs/x.md");
    expect(relativePath("docs/decisions", "record/decisions.d/ADR-1.md")).toBe("../../record/decisions.d/ADR-1.md");
    expect(relativePath("docs", "docs/x.md")).toBe("x.md");
  });
});

describe("rebase", () => {
  it("rebases a relative target from the source's frame to the output's, fragment kept", () => {
    expect(rebase("[Project memory](../../docs/project-memory.md#layers)", frame))
      .toBe("[Project memory](docs/project-memory.md#layers)");
  });

  it("leaves absolute, scheme, root and fragment-only targets as written", () => {
    const text = "[a](https://x.org/y) [b](#here) [c](/abs) [d](mailto:me)";
    expect(rebase(text, frame)).toBe(text);
  });

  it("leaves an HTML comment alone: a directive in one names a code, it does not cite it", () => {
    const text = "<!-- inactive-ok: DP-001 — about it --> and <!--\nDP-001\n-->";
    expect(rebase(text, frame)).toBe(text);
  });

  it("keeps a relative target as written when the frame does not move", () => {
    const same = { source: "docs/devlog/README.md", output: "docs/devlog/2026-09.md", paths };
    expect(rebase("[the source](../../docs/constitution.md)", same)).toBe("[the source](../../docs/constitution.md)");
  });

  it("writes a link to a site route against the site, when there is one", () => {
    // In a file, `#/page/work/x` is a dead anchor: the page is the site's (ADR-026).
    expect(rebase("[a](#/page/work/x) [b](#here)", { ...frame, site: "https://e.org/r/" }))
      .toBe("[a](https://e.org/r/#/page/work/x) [b](#here)");
    expect(rebase("[a](#/page/work/x)", frame)).toBe("[a](#/page/work/x)");
  });

  it("writes a wikilink as a link from the output, with its label and section", () => {
    expect(rebase("see [[ADR-013]] and [[DP-001|the first]] and [[ADR-013#why]]", frame)).toBe(
      "see [ADR-013](record/decisions.d/ADR-013.md) and [the first](record/principles.d/DP-001.md)" +
      " and [ADR-013](record/decisions.d/ADR-013.md#why)");
  });

  it("links a bare code that names a document, and leaves one that names none", () => {
    expect(rebase("DP-001 holds; NU-ADR-4 and ZZ-9 are not here", frame))
      .toBe("[DP-001](record/principles.d/DP-001.md) holds; NU-ADR-4 and ZZ-9 are not here");
  });

  it("shows an unresolved wikilink as written, never dropped", () => {
    expect(rebase("[[ZZ-9]]", frame)).toBe("[[ZZ-9]]");
  });

  it("leaves code spans and fenced blocks alone, and a code already in a link's label", () => {
    const text = "`DP-001` and [DP-001](../principles.d/DP-001.md)\n\n```\nDP-001 [[ADR-013]]\n```";
    expect(rebase(text, frame)).toBe(
      "`DP-001` and [DP-001](record/principles.d/DP-001.md)\n\n```\nDP-001 [[ADR-013]]\n```");
  });
});
