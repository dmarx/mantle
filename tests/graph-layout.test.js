// tests/graph-layout.test.js
import { describe, expect, it } from "vitest";
import { chainMarkdown, linesOf, outlineMarkdown, step } from "../src/core/graph-layout.js";

const link = (code) => `#/doc/${code}`;
const row = (o) => ({ line: "P-1", common: [], kind: "spine", depth: 0, facets: "Active", also: [], through: [], ...o });
const view = { title: "Lines", scheme: "P", spine: "`extends:`", invariant: "", relation: ["extends", "drawn_from"],
  words: { extends: "carries further", drawn_from: "drawn from" } };

describe("graph layout", () => {
  it("renders a step as luria does", () => {
    expect(step(row({ code: "P-1", title: "One" }), link)).toBe("[P-1](#/doc/P-1) — One *(Active)*");
    expect(step(row({ code: "P-1", title: "One", facets: "" }), link, "- alongside: ")).toBe("- alongside: [P-1](#/doc/P-1) — One");
  });

  it("groups rows into lines in query order", () => {
    const lines = linesOf([row({ code: "P-1" }), row({ code: "P-5", kind: "alongside" }), row({ line: "P-6", code: "P-6" })]);
    expect(lines.map((l) => [l.line, l.spine.length, l.alongside.length])).toEqual([["P-1", 1, 1], ["P-6", 1, 0]]);
  });

  it("says which relation holds each step to its parent, where the chain walks several", () => {
    const rows = [row({ code: "P-1", title: "One" }),
      row({ code: "P-2", title: "Two", depth: 1, how: ["drawn_from"] }),
      row({ code: "P-3", title: "Three", depth: 1, how: ["extends", "drawn_from"], also: [{ parent: "P-2", fields: ["extends"] }] })];
    const steps = (v) => chainMarkdown(v, rows, { link }).split("\n").filter((l) => l.startsWith("  - "));
    expect(steps(view)).toEqual(["  - [P-2](#/doc/P-2) — Two *(Active)* — drawn from",
      "  - [P-3](#/doc/P-3) — Three *(Active)* — carries further and drawn from — also carries further P-2"]);
    expect(steps({ ...view, relation: ["extends"] })[0]).toBe("  - [P-2](#/doc/P-2) — Two *(Active)*");
  });

  it("names the other parents by relation, in the chain's order, and what a step went through", () => {
    const md = chainMarkdown(view, [
      row({ code: "P-1", title: "One" }),
      row({ code: "P-4", title: "Four", depth: 1, through: ["A-1"],
        also: [{ parent: "P-3", fields: ["drawn_from"] }, { parent: "P-2", fields: ["extends", "drawn_from"] }] }),
    ], { link });
    expect(md).toBe("# Lines\n\n1 line, walked from `extends:` on P documents. Each step explains itself; this page is " +
      "the order they came in.\n\n## From One\n\n- [P-1](#/doc/P-1) — One *(Active)*\n  - [P-4](#/doc/P-4) — Four " +
      "*(Active)* — through [A-1](#/doc/A-1) — also carries further P-2; also drawn from P-3, P-2\n");
  });

  it("lays out a step no root reaches flat, and says why it has no place in the order", () => {
    const md = chainMarkdown(view, [
      row({ code: "P-1", title: "One" }),
      row({ code: "P-7", title: "Seven", depth: 5, cycle: true }), row({ code: "P-6", title: "Six", depth: 9, cycle: true }),
    ], { link });
    expect(md.split("\n").slice(4, 8)).toEqual(["## From One", "", "- [P-1](#/doc/P-1) — One *(Active)*",
      "- [P-7](#/doc/P-7) — Seven *(Active)* — in a loop, so no step of it comes first"]);
    expect(md).toContain("\n- [P-6](#/doc/P-6) — Six *(Active)* — in a loop, so no step of it comes first\n");
  });

  it("lists a line under every value it shares, and a line sharing none last", () => {
    const md = chainMarkdown({ ...view, invariant: "tags" }, [
      row({ code: "P-1", title: "One", common: ["y", "x"] }), row({ line: "P-6", code: "P-6", title: "Six" }),
    ], { link });
    expect(md.split("\n").filter((l) => l.startsWith("#"))).toEqual(
      ["# Lines", "## x", "### From One", "## y", "### From One", "## Sharing no `tags`", "### From Six"]);
  });

  it("writes an outline's patterns, counts and steps", () => {
    const md = outlineMarkdown({ title: "By conclusion", blurb: "See ADR-1.", patterns: [{ name: "a", match: "(c)" }, { name: "b", match: "(c)--(d)" }] },
      [row({ code: "P-8", title: "Eight" }), row({ code: "A-1", title: "Arg", depth: 1 })], [1, 0],
      { link, prose: (t) => t.replace("ADR-1", "[ADR-1](x)") });
    expect(md).toBe("# By conclusion\n\nSee [ADR-1](x).\n\n**a** · `(c)` · 1 match\n\n**b** · `(c)--(d)` · 0 matches\n\n" +
      "- [P-8](#/doc/P-8) — Eight *(Active)*\n  - [A-1](#/doc/A-1) — Arg *(Active)*\n");
    expect(outlineMarkdown({ title: "T", blurb: "", patterns: [{ name: "a", match: "(c)" }] }, [], [0], { link }))
      .toBe("# T\n\n`(c)` · 0 matches\n\nNo matches.\n");
  });
});
