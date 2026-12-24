// tests/links.test.js
// A document's links, grouped by how each reads on its page (luria ADR-174): an
// inbound link under its declared converse's label, beside the outbound ones of the
// same field, and a link with no name read backwards as a plain back reference.
import { describe, expect, it } from "vitest";

import { groupLinks } from "../src/core/links.js";

const row = (dir, relation, reading, label, other) => ({ dir, relation, reading, label, other, other_title: other });

describe("groupLinks", () => {
  it("groups by reading, under its label, in the order the rows came", () => {
    const { named, unnamed } = groupLinks([
      row("out", "extends", "extends", "Extends", "LIT-001"),
      row("in", "extends", "extended_by", "Extended by", "LIT-005"),
      row("in", "extends", "extended_by", "Extended by", "LIT-009"),
    ]);
    expect(named.map((g) => [g.label, g.links.map((l) => l.other)])).toEqual([
      ["Extends", ["LIT-001"]], ["Extended by", ["LIT-005", "LIT-009"]]]);
    expect(unnamed).toEqual([]);
  });

  it("puts a symmetric relation's two ends in one group", () => {
    const { named } = groupLinks([
      row("out", "compared_against", "compared_against", "Compared against", "LIT-002"),
      row("in", "compared_against", "compared_against", "Compared against", "LIT-007"),
    ]);
    expect(named).toHaveLength(1);
    expect(named[0].links.map((l) => l.other)).toEqual(["LIT-002", "LIT-007"]);
  });

  it("lists an inbound link with no converse as a back reference, by the relation its source states", () => {
    const { named, unnamed } = groupLinks([row("in", "cites_case", null, null, "LIT-001")]);
    expect(named).toEqual([]);
    expect(unnamed.map((l) => [l.relation, l.other])).toEqual([["cites_case", "LIT-001"]]);
  });
});
