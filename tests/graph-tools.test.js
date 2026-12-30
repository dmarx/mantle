// tests/graph-tools.test.js
// The tools views.yaml can name are those the viewer in src/vendor has (ADR-029).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the graph's tools", () => {
  it("are the viewer's own, with their parameters", () => {
    // The viewer's script for them is one line of it, and needs no browser.
    const script = read("../src/vendor/strata-g-graph.js").split("\n").find((line) => line.trim().startsWith("var StrataTools="));
    const has = new Function(`${script}; return StrataTools.available();`)();
    const named = JSON.parse(read("../mantle/neighbourhood.py").match(/^TOOLS = (\{[^}]*\})/m)[1]);
    expect(named).toEqual(Object.fromEntries(has.map((t) => [t.key, (t.plugin?.params ?? []).map((p) => p.key)])));
  });
});
