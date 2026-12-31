// tests/neighbourhood.test.js
// The graph on a document's page: which documents, where, and how they look (ADR-029).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTROLS, amongQuery, choose, expansion, colorOf, hasMenu, hasParts, marksQuery, neighbourhood, neighbours, sent, sizesOf, titlesQuery, toAdd } from "../src/core/neighbourhood.js";

const GRAPH = { max_nodes: 14, min_nodes: 2, height: 300, wheel: "zoom", hide_relations: [], label_by: "code", label_length: 24,
  hover_by: "title", color_by: null, colors: {}, palette: null, size_by: null, sizes: [5, 11], shape_by: [], controls: [], tools: [],
  legend: { fields: null, labels: {}, names: {}, self: "This document" } };
const COLORS = { ink: "#000", muted: "#666666", rule: "#ddd", paper: "#fff", accent: "#a00", link: "#00a" };

describe("which documents", () => {
  const links = [
    { other: "A-1", other_title: "One", relation: "line" }, { other: "A-1", other_title: "One", relation: "rests_on" },
    { other: "A-2", other_title: "Two", relation: "line" }, { other: "X-1", other_title: "Itself", relation: "rests_on" }];

  it("are those the page's links name, once each and never the document itself", () => {
    expect([...neighbours("X-1", links, GRAPH)]).toEqual([["A-1", "One"], ["A-2", "Two"]]);
  });

  it("leave out one linked only by a hidden relation", () => {
    expect([...neighbours("X-1", links, { ...GRAPH, hide_relations: ["line"] }).keys()]).toEqual(["A-1"]);
    expect(amongQuery(["A-1"], { ...GRAPH, hide_relations: ["line"] }).sql).toContain("relation NOT IN ('line')");
    expect(amongQuery(["A-1"], GRAPH).sql).not.toContain("NOT IN");
  });

  it("are the best connected to each other when there are too many, counting a pair once", () => {
    const edges = [{ source: "c", target: "d" }, { source: "a", target: "b" }, { source: "b", target: "a" }, { source: "d", target: "b" }];
    expect(choose(["a", "b", "c", "d"], edges, 2)).toEqual(["b", "d"]);
    expect(choose(["a", "b"], [], 5)).toEqual(["a", "b"]);
  });
});

describe("what the page asks for", () => {
  it("is nothing more when the bindings are what it has", () => expect(marksQuery(["A-1"], GRAPH)).toBeNull());
  it("is each bound field, once, with the scheme that colours it", () => {
    const { sql } = marksQuery(["A'1"], { ...GRAPH, label_by: "status", color_by: "status", size_by: "links" });
    expect(sql).toBe(`SELECT "code", "scheme", "status", "links" FROM 'graph.marks.parquet' WHERE code IN ('A''1')`);
  });
});

describe("how a document looks", () => {
  const views = [{ scheme: "A", display: { status: { as: "pill", values: { Active: { color: "green" } } } } }];

  it("takes the colour its field has on the site, then the graph's palette's, then none", () => {
    const graph = { ...GRAPH, color_by: "status" };
    expect(colorOf({ scheme: "A", status: "Active" }, graph, views)).toBe("green");
    expect(colorOf({ scheme: "A", status: "Odd" }, graph, views)).toBeNull();
    expect(colorOf({ scheme: "B", status: "Active" }, { ...graph, palette: ["red"] }, views)).toBe("red");
    expect(colorOf({ scheme: "A", status: null }, { ...graph, palette: ["red"] }, views)).toBeNull();
    expect(colorOf(undefined, graph, views)).toBeNull();
  });

  it("takes the colour assigned its kind by the build, which the graph's own still beats", () => {
    const graph = { ...GRAPH, color_by: "scheme", colors: { A: "blue" }, palette: ["red"], assigned: { A: "pink", B: "teal" } };
    expect(["A", "B", "C"].map((scheme) => colorOf({ scheme }, graph, []))).toEqual(["blue", "teal", "red"]);
  });

  it("takes the colour the graph gives its value before any other", () => {
    const graph = { ...GRAPH, color_by: "status", colors: { Active: "blue" }, palette: ["red"] };
    expect(colorOf({ scheme: "A", status: "Active" }, graph, views)).toBe("blue");
    expect(colorOf({ scheme: "A", status: "Odd" }, graph, views)).toBe("red");
  });

  it("has a size by area, the largest shown at the most and no number at the least", () => {
    const marks = new Map([["a", { links: 100 }], ["b", { links: 25 }], ["c", { links: null }]]);
    const sizes = sizesOf(["a", "b", "c", "d"], marks, { ...GRAPH, size_by: "links", sizes: [4, 10] });
    expect([...sizes.values()]).toEqual([10, 7, 4, 4]);
    expect([...sizesOf(["a"], new Map(), { ...GRAPH, size_by: "links" }).values()]).toEqual([5]);
  });
});

describe("neighbourhood", () => {
  const titles = new Map([["A-1", "The first of them"], ["A-2", "Two"], ["A-3", "Three"]]);
  const base = { code: "X-1", title: "Itself", titles, views: [], colors: COLORS, page: "https://site.example/r/#/doc/X-1",
    edges: [{ source: "X-1", target: "A-1" }, { source: "A-1", target: "X-1" }, { source: "A-2", target: "A-1" }, { source: "X-1", target: "A-3" }] };

  it("draws at most max_nodes besides the document, and only links between what it draws", () => {
    const view = neighbourhood({ ...base, graph: { ...GRAPH, max_nodes: 2 } });
    expect(view.nodes.map((n) => n.id)).toEqual(["X-1", "A-1", "A-2"]);
    expect(view.edges.map((e) => [e.source, e.target].sort().join())).toEqual(["A-1,X-1", "A-1,A-2"]);
  });

  it("asks the viewer for the picture alone, where a click opens a document but never its own", () => {
    const view = neighbourhood({ ...base, graph: GRAPH });
    expect(view).toMatchObject({ bare: true, navigateOnClick: true, wheel: "zoom" });
    expect(view.nodes[0]).toMatchObject({ id: "X-1", label: "X-1", title: "Itself", color: "#a00" });
    expect(view.nodes[0].url).toBeUndefined();
    expect(view.nodes[1]).toMatchObject({ title: "The first of them", color: "#00a", url: "https://site.example/r/#/doc/A-1" });
  });

  it("labels by the bound field, cut to length, and by the code where the field is empty", () => {
    const graph = { ...GRAPH, label_by: "title", label_length: 9, hover_by: "summary" };
    const view = neighbourhood({ ...base, graph, marks: [{ code: "A-1", summary: "Said" }] });
    expect(view.nodes.map((n) => n.label)).toEqual(["Itself", "The firs…", "Two", "Three"]);
    expect(view.nodes.map((n) => n.title)).toEqual(["X-1", "Said", "A-2", "A-3"]);
  });

  it("shows on hover what the site's format came to, or nothing", () => {
    const graph = { ...GRAPH, hover_by: "{title} ({status})" };
    expect(marksQuery(["A-1"], graph).sql).toContain('"hover.{title} ({status})"');
    const marks = [{ code: "A-1", "hover.{title} ({status})": "The first (Active)" }, { code: "A-2", "hover.{title} ({status})": "" }];
    const titled = (g, m) => neighbourhood({ ...base, graph: g, marks: m }).nodes.map((n) => n.title);
    expect(titled(graph, marks)).toEqual([undefined, "The first (Active)", undefined, undefined]);
    expect(titled({ ...GRAPH, hover_by: null }, [])).toEqual([undefined, undefined, undefined, undefined]);
    expect(marksQuery(["A-1"], { ...GRAPH, hover_by: null })).toBe(null);
  });

  it("leaves placing the nodes to the viewer, with the document linked to the most of them", () => {
    const view = neighbourhood({ ...base, graph: GRAPH });
    for (const node of view.nodes) {
      expect(node).not.toHaveProperty("x");
      expect(node).not.toHaveProperty("y");
    }
  });

  it("offers a reader no controls unless the site names some", () => {
    const view = neighbourhood({ ...base, graph: GRAPH });
    expect(view.controls).toBeUndefined();
    expect(view.nodes[0]).not.toHaveProperty("fullLabel");
  });

  it("gives each control named, in that order, starting at what the graph shows", () => {
    const { controls } = neighbourhood({ ...base, graph: { ...GRAPH, label_length: 30, controls: ["edge_width", "label_length"] } });
    expect(controls.map((c) => [c.sets, c.value])).toEqual([["edgeWidthScale", 1], ["labelLength", 30]]);
    for (const c of controls) expect(c.min <= c.value && c.value <= c.max).toBe(true);
  });

  it("lets the length control reach the lengths the site starts at, however short or long", () => {
    for (const label_length of [2, 200]) {
      const [c] = neighbourhood({ ...base, graph: { ...GRAPH, label_length, controls: ["label_length"] } }).controls;
      expect(c.min <= label_length && label_length <= c.max).toBe(true);
    }
  });

  it("sends the whole label with the control that can show it", () => {
    const graph = { ...GRAPH, label_by: "title", label_length: 9, controls: ["label_length"] };
    expect(neighbourhood({ ...base, graph }).nodes[1]).toMatchObject({ label: "The firs…", fullLabel: "The first of them" });
    expect(neighbourhood({ ...base, graph: { ...graph, controls: ["node_size"] } }).nodes[1]).not.toHaveProperty("fullLabel");
  });
});

describe("shaping by a field", () => {
  const graph = { ...GRAPH, shape_by: ["tags", "line"], controls: ["node_size"] };
  const base = { code: "X-1", title: "Itself", titles: new Map([["A-1", "One"], ["A-2", "Two"]]), edges: [], views: [], colors: COLORS, page: "https://site.example/" };
  const marks = [{ code: "X-1", "shape.tags": new Set(["ethics", "law"]), "shape.line": [] }, { code: "A-1", "shape.tags": ["law"], "shape.line": null }];
  const names = { tags: { label: "Topics", names: { law: "Law" } } };

  it("reads every value of the fields a reader can pick, whatever else is bound", () => {
    expect(marksQuery(["A-1"], graph).sql).toContain('SELECT "code", "scheme", "shape.tags", "shape.line" FROM');
  });

  it("offers those fields first in the menu, in the site's order and the record's words, and none to start with", () => {
    const { controls } = neighbourhood({ ...base, graph, marks, names });
    expect(controls.map((c) => c.sets)).toEqual(["shapeBy", "nodeScale"]);
    expect(controls[0]).toMatchObject({ value: null, options: [{ value: "tags", label: "Topics", names: { law: "Law" } }, { value: "line", label: "line" }] });
  });

  it("gives each node all it holds, and none to one the file doesn't have", () => {
    const { nodes } = neighbourhood({ ...base, graph, marks, names });
    expect(nodes.map((n) => n.values)).toEqual([{ tags: ["ethics", "law"], line: [] }, { tags: ["law"], line: [] }, { tags: [], line: [] }]);
  });

  it("makes a menu of its own, and sends nothing when the site names no field", () => {
    expect(hasMenu({ ...graph, controls: [] })).toBe(true);
    expect(hasMenu(GRAPH)).toBe(false);
    expect(neighbourhood({ ...base, graph: { ...GRAPH, controls: ["node_size"] }, marks }).nodes[0]).not.toHaveProperty("values");
  });
});

describe("the key", () => {
  const graph = { ...GRAPH, color_by: "scheme", colors: { CLAIM: "#111", TERM: "#222" }, shape_by: ["tags"] };
  const codes = ["C-1", "C-2", "T-1", "N-1", "L-1"];
  const base = { code: "X-1", title: "Itself", titles: new Map(codes.map((c) => [c, c])), edges: [], views: [], colors: COLORS, page: "https://site.example/",
    names: { scheme: { label: "Scheme", names: { CLAIM: "Claims", NOTE: "Notes", LIT: "Literature" } } },
    marks: [["X-1", "CLAIM"], ["C-1", "CLAIM"], ["C-2", "CLAIM"], ["T-1", "TERM"], ["N-1", "NOTE"], ["L-1", "LIT"]].map(([code, scheme]) => ({ code, scheme })) };
  const keyOf = (legend, more = {}) => neighbourhood({ ...base, ...more, graph: { ...graph, legend: legend && { ...GRAPH.legend, ...legend } } });

  it("says what each colour is and which documents it is about, the document's own first", () => {
    expect(keyOf({}).colorKey).toEqual({ label: "Scheme", entries: [
      { color: "#a00", label: "This document" }, { color: "#111", label: "Claims", nodes: ["C-1", "C-2"] },
      { color: "#00a", label: "Literature", nodes: ["L-1"] }, { color: "#00a", label: "Notes", nodes: ["N-1"] }, { color: "#222", label: "TERM", nodes: ["T-1"] }] });
  });

  it("calls things what the site says before what the record says, in the menu too", () => {
    const { colorKey, controls } = keyOf({ labels: { scheme: "Kind", tags: "About" }, names: { scheme: { TERM: "Words" }, tags: { law: "The law" } }, self: false });
    expect([colorKey.label, ...colorKey.entries.map((e) => e.label)]).toEqual(["Kind", "Claims", "Literature", "Notes", "Words"]);
    expect(controls[0].options).toEqual([{ value: "tags", label: "About", names: { law: "The law" } }]);
  });

  it("lists the fields named, or none, and the graph is drawn the same", () => {
    const marksOnly = keyOf({ fields: ["tags"] }), colorsOnly = keyOf({ fields: ["scheme"] }), none = keyOf(null);
    expect([marksOnly, colorsOnly, none].map((g) => [Boolean(g.colorKey), g.controls[0].options[0].key])).toEqual([[false, undefined], [true, false], [false, false]]);
    expect(none.nodes).toEqual(keyOf({}).nodes);
  });

  it("says so of a document without the field, and is absent when nothing is coloured by one", () => {
    const { colorKey } = keyOf({}, { marks: [] });
    expect(colorKey.entries[1]).toMatchObject({ color: "#00a", label: "No scheme" });
    expect(neighbourhood({ ...base, graph: GRAPH })).not.toHaveProperty("colorKey");
    expect([hasParts(GRAPH), hasParts({ ...GRAPH, color_by: "scheme" }), hasParts({ ...GRAPH, color_by: "scheme", legend: null })]).toEqual([false, true, false]);
  });
});

describe("what a click with the expansion tool adds", () => {
  const titles = new Map([["A-1", "One"], ["A-2", "Two"], ["A-3", "Three"], ["X-1", "Itself"]]);
  const edges = [{ source: "A-2", target: "B-1" }, { source: "A-2", target: "X-1" }, { source: "X-1", target: "A-2" }, { source: "A-1", target: "A-3" }, { source: "X-1", target: "B-1" }];
  const base = { code: "B-1", titles, known: ["X-1", "B-1"], sized: ["X-1", "B-1"], edges, graph: GRAPH, views: [], colors: COLORS, page: "https://site.example/" };

  it("is what isn't shown yet, the best connected first", () => {
    expect(toAdd(titles, ["X-1", "B-1"], edges)).toEqual(["A-2", "A-1", "A-3"]);
  });

  it("comes as many at a time as a graph opens with, and says how many are left", () => {
    const candidates = ["A-2", "A-1", "A-3"];
    const some = expansion({ ...base, candidates, graph: { ...GRAPH, max_nodes: 2 } });
    expect([some.nodes.map((n) => n.id), some.remaining]).toEqual([["A-2", "A-1"], 1]);
    const all = expansion({ ...base, candidates, graph: { ...GRAPH, max_nodes: 0 } });
    expect([all.nodes.length, all.remaining]).toEqual([3, 0]);
    const asked = expansion({ ...base, candidates, limit: 1, graph: { ...GRAPH, max_nodes: 2 } }); // the tool's own, over the site's
    expect([asked.nodes.length, asked.remaining]).toEqual([1, 2]);
  });

  it("is joined to the clicked document even by a mention, once to each it is linked to, and to nothing already joined", () => {
    const { edges: got } = expansion({ ...base, candidates: ["A-2", "A-1"] });
    expect(got.map((e) => [e.source, e.target].sort().join(" ")).sort()).toEqual(["A-1 B-1", "A-2 B-1", "A-2 X-1"]);
  });

  it("looks as it would have from the start, with its colours for the key", () => {
    const graph = { ...GRAPH, color_by: "scheme", colors: { A: "#00a" }, size_by: "links", label_by: "short", legend: { fields: null, labels: {}, names: {}, self: "This document" } };
    const marks = [{ code: "A-1", scheme: "A", links: 90, short: "Uno" }, { code: "X-1", scheme: "X", links: 9 }, { code: "B-1", scheme: "B", links: 4 }];
    const { nodes, colorKey } = expansion({ ...base, candidates: ["A-1"], graph, marks, names: { scheme: { label: "Scheme", names: { A: "Accounts" } } } });
    expect(nodes[0]).toMatchObject({ id: "A-1", label: "Uno", title: "One", color: "#00a", size: graph.sizes[1], url: "https://site.example/#/doc/A-1" });
    expect(colorKey).toEqual([{ color: "#00a", label: "Accounts", nodes: ["A-1"] }]);
  });
});

describe("letting a reader move the cutoff", () => {
  const many = (n) => new Map(Array.from({ length: n }, (_, i) => [`A-${i}`, `T${i}`]));
  const base = { code: "X-1", title: "Itself", edges: [{ source: "A-7", target: "A-8" }], views: [], colors: COLORS, page: "https://site.example/" };
  const graph = { ...GRAPH, max_nodes: 5, controls: ["max_nodes"] };
  const draw = (n, more = {}) => neighbourhood({ ...base, titles: many(n), graph: { ...graph, ...more } });

  it("sends the documents past the cutoff, best connected first, with a slider starting at it", () => {
    const view = draw(20);
    expect(view.nodes).toHaveLength(21);
    expect(view.nodes.slice(0, 3).map((n) => [n.id, n.pinned])).toEqual([["X-1", true], ["A-7", undefined], ["A-8", undefined]]);
    expect(view.controls).toEqual([{ key: "max_nodes", sets: "nodeLimit", label: "Documents shown", step: 1, value: 5, min: 2, max: 20 }]);
  });

  it("starts with the documents a graph without the slider has", () => {
    expect(draw(20).nodes.slice(0, 6).map((n) => n.id)).toEqual(draw(20, { controls: [] }).nodes.map((n) => n.id));
  });

  it("goes up to every linked document, however many", () => {
    expect([sent(graph, 300), sent({ ...graph, controls: [] }, 300)]).toEqual([300, 5]);
  });

  it("opens with every linked document when the cutoff is 0, and the slider can still show fewer", () => {
    expect(draw(300, { max_nodes: 0, controls: [] }).nodes).toHaveLength(301);
    const { nodes, controls } = draw(300, { max_nodes: 0 });
    expect(nodes).toHaveLength(301);
    expect(controls[0]).toMatchObject({ value: 300, min: 2, max: 300 });
    expect(hasMenu({ ...graph, max_nodes: 0 }, 2)).toBe(false);
  });

  it("is not offered where nothing is cut, or where the site doesn't list it", () => {
    expect(draw(5)).not.toHaveProperty("controls");
    expect(draw(20, { controls: ["node_size"] }).controls.map((c) => c.key)).toEqual(["node_size"]);
    expect([hasMenu(graph, 5), hasMenu(graph, 6), hasMenu({ ...graph, controls: [] }, 6)]).toEqual([false, true, false]);
  });
});

describe("the controls a site can name", () => {
  it("are those the build accepts", () => {
    const build = readFileSync(new URL("../mantle/neighbourhood.py", import.meta.url), "utf8");
    const accepted = build.match(/^CONTROLS = \((.*)\)/m)[1].match(/\w+/g);
    expect(Object.keys(CONTROLS)).toEqual(accepted);
  });
});

describe("what a chapter or a page cites", () => {
  const titles = new Map([["A-1", "One"], ["A-2", "Two"], ["A-3", "Three"]]);
  const edges = [{ source: "A-2", target: "A-3" }];

  it("is drawn with none of them in the middle, and none a link to nowhere", () => {
    const drawn = neighbourhood({ code: null, title: "Cited", titles, edges, graph: GRAPH, views: [], colors: COLORS, page: "https://x.org/#/page/a" });
    expect(drawn.nodes.map((n) => n.id)).toEqual(["A-2", "A-3", "A-1"]);
    expect(drawn.nodes.every((n) => n.url && !n.pinned && n.color === COLORS.link)).toBe(true);
    expect(drawn.edges).toHaveLength(1);
    expect(drawn.title).toBe("Cited");
  });

  it("has a key with no entry for a document of the page's own", () => {
    const graph = { ...GRAPH, color_by: "scheme", colors: { A: "red" } };
    const marks = [...titles.keys()].map((code) => ({ code, scheme: "A" }));
    const { colorKey } = neighbourhood({ code: null, title: "Cited", titles, edges, marks, graph, views: [], colors: COLORS, page: "https://x.org/" });
    expect(colorKey.entries.map((e) => e.label)).toEqual(["A"]);
  });

  it("is joined by citations too, but not by one of a relation the graph hides", () => {
    expect(amongQuery(["A-1"], GRAPH).files).toEqual(["graph.edges.parquet"]);
    const plain = amongQuery(["A-1"], GRAPH, true);
    expect(plain.files).toEqual(["graph.edges.parquet", "graph.cites.parquet"]);
    expect(plain.sql).not.toContain("NOT IN");
    expect(amongQuery(["A-1"], { ...GRAPH, hide_relations: ["line"] }, true).sql)
      .toContain("AND (source, target) NOT IN (SELECT (source, target) FROM 'graph.edges.parquet' WHERE NOT (relation NOT IN ('line')))");
  });

  it("is read by code, a quote in one kept inside it", () => expect(titlesQuery(["A'1"]).sql).toContain("IN ('A''1')"));
});
