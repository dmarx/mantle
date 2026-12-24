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
});
