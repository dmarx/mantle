// tests/references.test.js
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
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

describe("rebase with documents a binding writes elsewhere", () => {
  const docs = new Map([...paths, ["DOC-002", "record/docs.d/DOC-002.md"]]);
  const published = new Map([["record/docs.d/DOC-002.md", "docs/how-to/ci.md"]]);
  const from = { source: "record/docs.d/DOC-001.md", output: "docs/quickstart.md", paths: docs, published };

  it("lands a code, a wikilink with its section, and a link to the source on the written file", () => {
    expect(rebase("See DOC-002, [[DOC-002#inputs|the inputs]] and [CI](DOC-002.md#cache).", from)).toBe(
      "See [DOC-002](how-to/ci.md), [the inputs](how-to/ci.md#inputs) and [CI](how-to/ci.md#cache).");
  });

  it("still lands a document no binding writes on its source", () => {
    expect(rebase("DP-001", from)).toBe("[DP-001](../record/principles.d/DP-001.md)");
  });

  it("moves a link to a written document even when the frames are the same", () => {
    const same = { ...from, output: "record/docs.d/x.md" };
    expect(rebase("[CI](DOC-002.md)", same)).toBe("[CI](../../docs/how-to/ci.md)");
  });
});

describe("rebase of a link whose label is code", () => {
  it("rebases the target of a link labelled with a code span, and leaves a bare code span alone", () => {
    expect(rebase("[`luria lint`](../../docs/cli.md#luria-lint) and `ADR-013`", frame))
      .toBe("[`luria lint`](docs/cli.md#luria-lint) and `ADR-013`");
  });

  it("leaves a link inside a fenced block as written", () => {
    const text = "```\n[`x`](../../docs/cli.md)\n```";
    expect(rebase(text, frame)).toBe(text);
  });
});

describe("rebase of an HTML tag's path", () => {
  it("rebases a relative src or href, and leaves an absolute one", () => {
    const from = { source: "record/passages.d/SEC-7.md", output: "README.md", paths };
    expect(rebase('<p align="center">\n  <img src="../../assets/logo.svg"\n       alt="Logo" width="480">\n</p>', from))
      .toBe('<p align="center">\n  <img src="assets/logo.svg"\n       alt="Logo" width="480">\n</p>');
    expect(rebase('<a href="https://x.org/a.md">x</a>', from)).toBe('<a href="https://x.org/a.md">x</a>');
  });
});

// The cases luria's own linker is held to as well (tests/test_reference_vectors.py): a code mantle leaves
// bare where luria links it is a `luria lint` finding on every page that carries it.
describe("rebase links the codes luria links", () => {
  const { cases } = JSON.parse(readFileSync(new URL("./reference-vectors.json", import.meta.url), "utf8"));
  const shared = new Map([["ADR-013", "ADR-013.md"], ["DP-001", "DP-001.md"]]);
  const linkedCodes = (text) => [...text.matchAll(/\[([A-Z][A-Z0-9]*-\d+)\]\(/g)].map((m) => m[1]);
  for (const { text, links } of cases) {
    it(JSON.stringify(text), () => {
      expect(linkedCodes(rebase(text, { source: "x.md", output: "x.md", paths: shared }))).toEqual(links);
    });
  }
});

describe("a composed page's frame", () => {
  // scripts/publish.mjs lays a page's passages out from the repository's root, leaving codes to the page.
  const page = (text) => rebase(text, { source: "record/passages.d/SEC-001.md", output: "", paths: new Map() });
  it("moves links and images to the root, and leaves codes as written", () => {
    expect(page('![l](../../static/a.png) <img src="../../static/b.png"> [r](../decisions.d/ADR-001.md) ADR-002 [[ADR-003]] [p](#/page/x)'))
      .toBe('![l](static/a.png) <img src="static/b.png"> [r](record/decisions.d/ADR-001.md) ADR-002 [[ADR-003]] [p](#/page/x)');
  });
});
