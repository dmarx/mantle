// tests/compose.test.js
import { describe, expect, it } from "vitest";
import { compose, withoutTitle } from "../src/core/compose.js";

const entries = {
  "SEC-1": { code: "SEC-1", title: "Root", body: "\n# SEC-1: Root\n\nIntro.\n", parts: ["SEC-2", "SEC-3"] },
  "SEC-2": { code: "SEC-2", title: "Rules", body: "# SEC-2: Rules\n\n- one\n- two\n", parts: [] },
  "SEC-3": { code: "SEC-3", title: "Listed", body: "# SEC-3: Listed\n\nThese:\n", parts: [], query: "things" },
};
const source = { entry: (code) => entries[code] ?? null, query: (name) => (name === "things" ? "- a\n- b\n" : null) };

describe("withoutTitle", () => {
  it("drops the leading `# CODE: title` heading, as luria's body does", () => {
    expect(withoutTitle("\n# SEC-1: Root\n\nIntro.")).toBe("\nIntro.");
    expect(withoutTitle("No heading.")).toBe("No heading.");
  });
});

describe("compose", () => {
  it("lays each passage out at its depth: heading, body, query result, then its parts", () => {
    expect(compose("SEC-1", source)).toBe(
      "# Root\n\nIntro.\n\n## Rules\n\n- one\n- two\n\n## Listed\n\nThese:\n\n- a\n- b\n");
  });

  it("lays out each query a passage names in a list, in order, after its body", () => {
    const many = { "SEC-1": { code: "SEC-1", title: "Report", body: "Prose.", parts: [], query: ["count", "rows"] } };
    const out = compose("SEC-1", { entry: (c) => many[c], query: (name) => ({ count: "**2 rows.**", rows: "- a\n- b" })[name] ?? null });
    expect(out).toBe("# Report\n\nProse.\n\n**2 rows.**\n\n- a\n- b\n");
  });

  it("refuses a query in a list the publication does not define, naming it", () => {
    const many = { "SEC-1": { code: "SEC-1", title: "Report", body: "", parts: [], query: ["count", "gone"] } };
    expect(() => compose("SEC-1", { entry: (c) => many[c], query: (n) => (n === "count" ? "x" : null) }))
      .toThrow("SEC-1 names the query `gone`, which this publication does not define");
  });

  it("refuses a part that names no document, naming both", () => {
    const bad = { ...source, entry: (c) => (c === "SEC-2" ? null : entries[c]) };
    expect(() => compose("SEC-1", bad)).toThrow("SEC-1 lists part SEC-2, which is no document here");
  });

  it("refuses a query the publication does not define, naming it", () => {
    const bad = { ...source, query: () => null };
    expect(() => compose("SEC-1", bad)).toThrow("SEC-3 names the query `things`, which this publication does not define");
  });

  it("refuses a cycle", () => {
    const loop = { entry: (c) => ({ code: c, title: c, body: "", parts: [c === "A-1" ? "A-2" : "A-1"] }), query: () => null };
    expect(() => compose("A-1", loop)).toThrow("A-1 → A-2 → A-1");
  });

  it("lays a passage's preface between its heading and its body, a level down", () => {
    const brief = {
      "B-1": { code: "B-1", title: "A brief", body: "# B-1: A brief\n\n## Task\n\nDo it.\n", preface: ["SEC-9"] },
      "SEC-9": { code: "SEC-9", title: "Standing instructions", body: "Bind every brief.", parts: ["SEC-10"] },
      "SEC-10": { code: "SEC-10", title: "Every worker", body: "Cite.", parts: [] },
    };
    expect(compose("B-1", { entry: (c) => brief[c] ?? null, query: () => null })).toBe(
      "# A brief\n\n## Standing instructions\n\nBind every brief.\n\n### Every worker\n\nCite.\n\n## Task\n\nDo it.\n");
  });

  it("fills a page's term into its passages: `{term.label}`, `{term.value}` and `{term.blurb}`", () => {
    const page = { "SEC-1": { code: "SEC-1", title: "Backlog: {term.label}", body: "Leads for {term.blurb} (`{term.value}`).",
      parts: [], query: "rows" } };
    const term = { value: "reading", label: "Reading", blurb: "read a work" };
    const seen = [];
    const out = compose("SEC-1", { entry: (c) => page[c], query: (name, e, t) => { seen.push(t); return "- row"; } }, term);
    expect(out).toBe("# Backlog: Reading\n\nLeads for read a work (`reading`).\n\n- row\n");
    expect(seen).toEqual([term]);
  });

  it("refuses a preface that names no document, naming both", () => {
    const bad = { "B-1": { code: "B-1", title: "B", body: "", preface: ["SEC-404"] } };
    expect(() => compose("B-1", { entry: (c) => bad[c] ?? null, query: () => null }))
      .toThrow("B-1 lists preface SEC-404, which is no document here");
  });
});

describe("a passage with no heading", () => {
  it("lays out no heading, and its preface and parts at its own depth", () => {
    const e = {
      "DOC-1": { code: "DOC-1", title: "Luria", heading: false, preface: ["SEC-9"],
        body: "# DOC-1: Luria\n\nSite line.\n\n# Luria\n\nIntro.\n", parts: ["SEC-2"] },
      "SEC-9": { code: "SEC-9", title: "Banner", heading: false, body: "# SEC-9: Banner\n\n<img>\n", query: "things" },
      "SEC-2": entries["SEC-2"],
    };
    const src = { entry: (c) => e[c] ?? null, query: source.query };
    expect(compose("DOC-1", src)).toBe("<img>\n\n- a\n- b\n\nSite line.\n\n# Luria\n\nIntro.\n\n# Rules\n\n- one\n- two\n");
  });
});
