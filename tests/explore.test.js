// tests/explore.test.js
import { describe, expect, it } from "vitest";
import { appSource, exploreHref } from "../src/core/explore.js";
import { parseRoute, partOf } from "../src/core/view.js";

const manifest = {
  views: [{ name: "LIT", scheme: "LIT", sorts: ["number"], filters: [{ field: "status" }] }],
  graphs: [{ name: "lineage" }], terms: [{ field: "tags" }],
};

describe("the graph page's routes", () => {
  it("opens the whole record, or what another route of the site shows", () => {
    expect(parseRoute("#/explore", manifest)).toEqual({ kind: "explore", at: "" });
    for (const at of ["/doc/LIT-001", "/list/LIT?status=Active", "/graph/lineage"]) {
      expect(parseRoute(exploreHref(`#${at}`), manifest)).toEqual({ kind: "explore", at });
      expect(appSource(at)).toBe(`strata-g/index.html#${at}`);
    }
    expect(partOf({ kind: "explore", at: "" }, manifest)).toBe("graph");
  });

  it("refuses by name what the site or the app does not have", () => {
    expect(() => parseRoute("#/explore/graph/nope", manifest)).toThrow(/no graph view `nope`/);
    expect(() => parseRoute("#/explore/list", manifest)).toThrow(/not `\/list`/);
    expect(() => parseRoute("#/explorer", manifest)).toThrow(/not one this site serves/);
  });
});
