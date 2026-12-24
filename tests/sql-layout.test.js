// tests/sql-layout.test.js
import { describe, expect, it } from "vitest";
import { fill, sqlLayout } from "../src/core/sql-layout.js";

const rows = [
  { line: "Agency", code: "SYN-1", title: "One | two", status: "Current", kinds: ["CLAIM", "TERM"] },
  { line: "Agency", code: "SYN-2", title: "Three", status: "Proposed", kinds: null },
  { line: "Power", code: "SYN-3", title: "Four", status: "Current", kinds: [] },
];

describe("fill", () => {
  it("fills {column} from the row: a list joined by commas, null as nothing", () => {
    expect(fill("{code} ({kinds}) {missing}", rows[0])).toBe("SYN-1 (CLAIM, TERM) ");
    expect(fill("{code}: {kinds}", rows[1])).toBe("SYN-2: ");
  });

  it("refuses a column the query does not return, naming the ones it does", () => {
    expect(() => fill("{nope}", rows[0], { strict: true })).toThrow("`nope` is not a column of the query; it returns line, code, title, status, kinds");
  });
});

describe("sqlLayout", () => {
  it("lays rows out as a table, a cell's pipes escaped", () => {
    const spec = { layout: "table", columns: [{ header: "entry", value: "{code}: {title}" }, { header: "status", value: "{status}" }] };
    expect(sqlLayout(spec, rows.slice(0, 2))).toBe(
      "| entry | status |\n|---|---|\n| SYN-1: One \\| two | Current |\n| SYN-2: Three | Proposed |");
  });

  it("lays rows out as a list", () => {
    expect(sqlLayout({ layout: "list", item: "{code}: {title}" }, rows.slice(1)))
      .toBe("- SYN-2: Three\n- SYN-3: Four");
  });

  it("lays rows out as lines, each its own text, so the query can nest and indent", () => {
    const tree = [{ text: "- One" }, { text: "  - Two" }, { text: "" }, { text: "## Three" }];
    expect(sqlLayout({ layout: "lines", item: "{text}" }, tree)).toBe("- One\n  - Two\n\n## Three");
  });

  it("walks a tree depth-first from its roots, each node once, a node met again as a pointer", () => {
    const rows = [
      { node: "A", parent: null, title: "Alpha", note: "" },
      { node: "B", parent: "A", title: "Beta", note: "" },
      { node: "C", parent: "B", title: "Gamma", note: " (via X)" },
      { node: "A", parent: "C", title: "Alpha", note: "" }, // a cycle back to the root
      { node: "D", parent: null, title: "Delta", note: "" },
      { node: "B", parent: "D", title: "Beta", note: "" }, // shown already, under A
      { node: "C", parent: null, title: "Gamma", note: "" }, // a root already shown is skipped
    ];
    const spec = { layout: "tree", item: "{node}: {title}{note}", again: "{node}, above{note}", heading: "From {title}", level: 2 };
    expect(sqlLayout(spec, rows)).toBe([
      "## From Alpha", "", "- A: Alpha", "  - B: Beta", "    - C: Gamma (via X)", "      - A, above", "",
      "## From Delta", "", "- D: Delta", "  - B, above"].join("\n"));
    expect(sqlLayout({ layout: "tree", item: "{node}" }, rows.slice(4, 6))).toBe("- D\n  - B");
    expect(() => sqlLayout({ layout: "tree", item: "{node}" }, [{ node: "A" }])).toThrow("`parent` is not a column");
  });

  it("says what its `empty` says when there are no rows, and nothing otherwise", () => {
    expect(sqlLayout({ layout: "list", item: "{code}", empty: "*None yet.*" }, [])).toBe("*None yet.*");
    expect(sqlLayout({ layout: "table", columns: [{ header: "a", value: "{code}" }] }, [])).toBe("");
  });

  it("groups rows into sections in the order the query returns them, each laid out by `then`", () => {
    const spec = { layout: "sections", by: "line", heading: "{line}", level: 2, intro: "{line} lines.",
      then: { layout: "sections", by: "code", heading: "{code}: {title}", level: 3, then: { layout: "list", item: "{status}" } } };
    expect(sqlLayout(spec, rows)).toBe([
      "## Agency", "Agency lines.", "### SYN-1: One | two", "- Current", "### SYN-2: Three", "- Proposed",
      "## Power", "Power lines.", "### SYN-3: Four", "- Current"].join("\n\n"));
  });

  it("refuses a layout it does not know, naming the ones it does", () => {
    expect(() => sqlLayout({ layout: "grid" }, rows)).toThrow("layout `grid` is not one of table, list, lines, sections, tree");
  });

  it("lays a section out with no heading, for a line above a table", () => {
    const spec = { layout: "sections", by: "n", intro: "{n} leads:", then: { layout: "list", item: "{code}" } };
    expect(sqlLayout(spec, [{ n: 2, code: "A" }, { n: 2, code: "B" }])).toBe("2 leads:\n\n- A\n- B");
  });

  it("lays out no rows for a group whose `members` column is null, as a LEFT JOIN keeps an empty group", () => {
    const spec = { layout: "sections", by: "m", heading: "{m}", members: "code", then: { layout: "list", item: "{code}", empty: "none" } };
    expect(sqlLayout(spec, [{ m: "x", code: "A" }, { m: "y", code: null }])).toBe("## x\n\n- A\n\n## y\n\nnone");
  });
});
