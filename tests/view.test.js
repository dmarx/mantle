// tests/view.test.js
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { atFront, cellValues, docLayout, docQuery, fnv1a, linksQuery, listHref, listQuery, pageTitle, parseRoute, partOf, pillOf, pillsOf, shardOf, sourceHref } from "../src/core/view.js";

const VECTORS = JSON.parse(readFileSync(new URL("fnv1a-vectors.json", import.meta.url), "utf-8"));

// What make_data.py writes into manifest.json, shrunk: LIT has 120 rows in
// shards of 100 ranks; its status-ranked copies hold Active (ranks 0..79)
// then Rejected (80..119). DP is empty.
const LIT = {
  name: "LIT", scheme: "LIT", title: "Works", blurb: "One per work.", n: 120,
  columns: [{ name: "code", label: "Code", sort: "number" }, { name: "title", label: "Title", sort: "title" },
    { name: "status", label: "Status", sort: null }, { name: "published", label: "Published", sort: "published" }],
  sorts: ["number", "title", "published"],
  filters: [{ field: "status", label: "Status", values: [
    { value: "Active", label: "In the anthology", blurb: "", n: 80, offset: 0 },
    { value: "Rejected", label: "Rejected", blurb: "", n: 40, offset: 80 }] },
  { field: "kind", label: "Kind", values: [{ value: "paper", label: "Paper", blurb: "", n: 120, offset: 0 }] }],
};
const DP = { ...LIT, name: "DP", scheme: "DP", n: 0, filters: [] };
const manifest = { pageSize: 50, shardRows: 100, documentShards: 4, views: [LIT, DP] };
const list = (patch) => ({ kind: "list", view: "LIT", sort: "number", dir: "asc", page: 1, filter: null, ...patch });

describe("what the site opens on", () => {
  const opens = (home, more = {}) => ({ ...manifest, ...more, home });

  it("is a file of the repository, shown at the site's own address", () => {
    const site = opens({ kind: "file", path: "README.md", images: [] }, { docs: { scheme: "DOC", home: "DOC-001" } });
    for (const hash of ["", "#/", "#"]) expect(parseRoute(hash, site)).toEqual({ kind: "home", path: "README.md" });
    expect(partOf(parseRoute("", site), site)).toBe(null);
    expect(parseRoute("#/list", site)).toEqual({ kind: "views" });
    expect(parseRoute("#/docs", site)).toEqual({ kind: "doc", code: "DOC-001" });
  });

  it("is any of its routes", () => {
    expect(parseRoute("", opens({ kind: "route", route: "/list" }))).toEqual({ kind: "views" });
    expect(parseRoute("#/", opens({ kind: "route", route: "/doc/ADR-001" }))).toEqual({ kind: "doc", code: "ADR-001" });
  });

  it("is the site's own address, whatever it opens on", () => {
    for (const hash of ["", "#", "#/", "#/?x=1"]) expect(atFront(hash)).toBe(true);
    for (const hash of ["#/list", "#/page/home", "#/doc/ADR-001"]) expect(atFront(hash)).toBe(false);
  });

  it("is titled by the site alone", () => {
    expect(pageTitle("", { site: { title: "Nucleation" } })).toBe("Nucleation");
    expect(pageTitle("Browse", { site: { title: "Nucleation" } })).toBe("Browse · Nucleation");
  });
});

describe("where a page's file is", () => {
  it("is where the repository shows it, or nowhere", () => {
    const site = { repository: { source: "https://github.com/o/r/blob/HEAD/" } };
    expect(sourceHref("record/a d/ADR-001.md", site)).toBe("https://github.com/o/r/blob/HEAD/record/a%20d/ADR-001.md");
    expect(sourceHref("record/ADR-001.md", {})).toBe(null);
    expect(sourceHref("", site)).toBe(null);
  });
});

describe("a site with docs", () => {
  const withDocs = () => ({ ...manifest, docs: { scheme: "DOC", home: "DOC-001", sourceUrl: "", paths: {} } });

  it("opens on the docs' home, and keeps the record's lists at #/list", () => {
    expect(parseRoute("", withDocs())).toEqual({ kind: "doc", code: "DOC-001" });
    expect(parseRoute("#/", withDocs())).toEqual({ kind: "doc", code: "DOC-001" });
    expect(parseRoute("#/docs", withDocs())).toEqual({ kind: "doc", code: "DOC-001" });
    expect(parseRoute("#/list", withDocs())).toEqual({ kind: "views" });
  });

  it("refuses #/docs on a site with none", () => {
    expect(() => parseRoute("#/docs", manifest)).toThrow("names no `docs`");
  });

  it("says which part a route is in", () => {
    expect(partOf({ kind: "doc", code: "DOC-004" }, withDocs())).toBe("docs");
    expect(partOf({ kind: "doc", code: "DOCX-4" }, withDocs())).toBe("record");
    expect(partOf({ kind: "views" }, withDocs())).toBe("record");
    expect(partOf({ kind: "search" }, withDocs())).toBe(null);
    expect(partOf({ kind: "doc", code: "DOC-004" }, manifest)).toBe("record");
  });
});

describe("parseRoute", () => {
  it("opens on the list of views", () => {
    expect(parseRoute("", manifest)).toEqual({ kind: "views" });
    expect(parseRoute("#/list", manifest)).toEqual({ kind: "views" });
  });

  it("defaults a view to its first sort, ascending, page 1, unfiltered", () => {
    expect(parseRoute("#/list/LIT", manifest)).toEqual(list());
  });

  it("reads sort, direction, page and one filter", () => {
    expect(parseRoute("#/list/LIT?sort=title&dir=desc&page=2&status=Active", manifest))
      .toEqual(list({ sort: "title", dir: "desc", page: 2, filter: { field: "status", value: "Active" } }));
  });

  it("hands a term index's routes to terms.js", () => {
    const withTerms = { ...manifest, terms: [{ field: "tags", values: [] }] };
    expect(parseRoute("#/terms/tags", withTerms)).toEqual({ kind: "terms", field: "tags" });
    expect(() => parseRoute("#/terms/line", withTerms)).toThrow("no term index `line`");
  });

  it("keeps the literature route, as the LIT view", () => {
    expect(parseRoute("#/literature?sort=title&status=Rejected", manifest))
      .toEqual(list({ sort: "title", filter: { field: "status", value: "Rejected" } }));
  });

  it("reads a document page's code", () => {
    expect(parseRoute("#/doc/LIT-001~3", manifest)).toEqual({ kind: "doc", code: "LIT-001~3" });
    expect(parseRoute("#/doc/ADR%2D007", manifest)).toEqual({ kind: "doc", code: "ADR-007" });
  });

  it("refuses what it cannot mean, by name", () => {
    expect(() => parseRoute("#/nowhere", manifest)).toThrow(/route `\/nowhere`/);
    expect(() => parseRoute("#/list/NOPE", manifest)).toThrow(/no view `NOPE`/);
    expect(() => parseRoute("#/list/LIT?sort=body", manifest)).toThrow(/sort `body` is not one view `LIT` declares/);
    expect(() => parseRoute("#/list/LIT?dir=sideways", manifest)).toThrow(/direction/);
    expect(() => parseRoute("#/list/LIT?page=0", manifest)).toThrow(/page/);
    expect(() => parseRoute("#/list/LIT?colour=red", manifest)).toThrow(/`colour` is not a filter of view `LIT`/);
    expect(() => parseRoute("#/list/LIT?status=Active&kind=paper", manifest)).toThrow(/one filter at a time/);
  });
});

describe("listHref", () => {
  it("writes routes that read back, leaving defaults out", () => {
    const s = list({ filter: { field: "status", value: "Active" } });
    expect(listHref(s, { page: 2 })).toBe("#/list/LIT?page=2&status=Active");
    expect(parseRoute(listHref(s, { sort: "title", dir: "desc" }), manifest)).toEqual({ ...s, sort: "title", dir: "desc" });
    expect(listHref(list(), {})).toBe("#/list/LIT");
    expect(listHref(s, { filter: null })).toBe("#/list/LIT");
    const byTitle = { ...manifest, views: [{ ...LIT, sorts: ["title", "number"] }] };
    expect(parseRoute("#/list/LIT", byTitle).sort).toBe("number");
    expect(parseRoute("#/list/LIT", { ...manifest, views: [{ ...LIT, sorts: ["title"] }] }).sort).toBe("title");
  });
});

describe("shards", () => {
  it("hashes a code with 32-bit FNV-1a over its UTF-8 bytes, as make_data.py does", () => {
    // The same vectors are checked against make_data.py's fnv1a by
    // tests/test_make_data.py, so the two cannot drift apart.
    for (const [text, hash] of Object.entries(VECTORS)) expect(fnv1a(text)).toBe(hash);
  });

  it("puts a code in the shard its hash names", () => {
    expect(shardOf("a", 4)).toBe(0xe40c292c % 4);
  });
});

describe("listQuery", () => {
  const cols = `"number", "code", "title", "status", "published"`;

  it("reads an ascending page as a rank range of the shard holding it", () => {
    expect(listQuery(list({ sort: "title" }), manifest)).toMatchObject({
      files: ["view.LIT.by-title.0.parquet"], total: 120, pages: 3,
      sql: `SELECT ${cols} FROM read_parquet(['view.LIT.by-title.0.parquet']) WHERE "rank" BETWEEN 0 AND 49 ORDER BY "rank" ASC`,
    });
  });

  it("reads across two shards when a page straddles them", () => {
    // Descending page 1 of 120 is ranks 119..70: shards 0 and 1.
    const q = listQuery(list({ dir: "desc" }), manifest);
    expect(q.files).toEqual(["view.LIT.by-number.0.parquet", "view.LIT.by-number.1.parquet"]);
    expect(q.sql).toContain(`WHERE "rank" BETWEEN 70 AND 119 ORDER BY "rank" DESC`);
  });

  it("stops at the last rank on a short last page", () => {
    expect(listQuery(list({ page: 3 }), manifest).sql).toContain(`BETWEEN 100 AND 119`);
  });

  it("reads a filtered page from the copy ranked by that field, offset to the value's first rank", () => {
    const q = listQuery(list({ filter: { field: "status", value: "Rejected" } }), manifest);
    expect(q.files).toEqual(["view.LIT.by-status-number.0.parquet", "view.LIT.by-status-number.1.parquet"]);
    expect(q.sql).toContain(`WHERE "rank" BETWEEN 80 AND 119 ORDER BY "rank" ASC`);
    expect(q.total).toBe(40);
  });

  it("refuses a value the manifest does not count, and a page past the last", () => {
    expect(() => listQuery(list({ filter: { field: "status", value: "Nope" } }), manifest)).toThrow(/`Nope` has no documents in view `LIT`/);
    expect(() => listQuery(list({ page: 4 }), manifest)).toThrow(/past the last page, 3/);
  });

  it("answers an empty view without a query", () => {
    expect(listQuery(list({ view: "DP" }), manifest)).toEqual({ files: [], sql: null, total: 0, pages: 1 });
  });
});

describe("document page", () => {
  it("looks a document up by code in its shard, quoting the code as a literal", () => {
    const k = shardOf("O'X-1", 4);
    expect(docQuery("O'X-1", manifest)).toEqual({
      files: [`documents.${k}.parquet`],
      sql: `SELECT * FROM 'documents.${k}.parquet' WHERE "code" = 'O''X-1'`,
    });
  });

  it("reads its links, both directions, from the same shard number", () => {
    const k = shardOf("LIT-001", 4);
    expect(linksQuery("LIT-001", manifest)).toEqual({
      files: [`links.${k}.parquet`],
      sql: `SELECT "dir", "relation", "reading", "label", "other", "other_title" FROM 'links.${k}.parquet' WHERE "doc" = 'LIT-001' ORDER BY "dir" DESC, "reading", "relation", "other"`,
    });
  });
});

describe("graph routes", () => {
  const manifest = { views: [], graphs: [{ name: "argument", kind: "chain", sql: "SELECT 1", counts: [] },
    { name: "argued_for", kind: "outline", sql: "SELECT 2", counts: ["SELECT 3"] }] };
  it("parses a graph view by name and refuses an unknown one with the ones there are", async () => {
    const { parseRoute } = await import("../src/core/view.js");
    expect(parseRoute("#/graph/argument", manifest)).toEqual({ kind: "graph", name: "argument" });
    expect(() => parseRoute("#/graph/nope", manifest)).toThrow("the record's are argument, argued_for");
  });
  it("loads the three graph files as tables, then runs the view's SQL and counts", async () => {
    const { graphQueries } = await import("../src/core/view.js");
    const q = graphQueries(manifest.graphs[1]);
    expect(q.load.map((s) => s.sql)).toEqual(["nodes", "edges", "vals"].map(
      (t) => `CREATE TABLE IF NOT EXISTS ${t} AS SELECT * FROM 'graph.${t}.parquet'`));
    expect(q.rows.sql).toBe("SELECT 2");
    expect(q.counts.map((c) => c.sql)).toEqual(["SELECT 3"]);
  });
});

describe("presentation the producer declares", () => {
  const palette = ["#111", "#222", "#333"];
  const view = { display: {
    status: { as: "pill", values: { Active: { color: "green" }, Superseded: { color: "#888", label: "Retired" } } },
    tags: { as: "pill", palette, values: { record: { label: "Record" } } },
    when: { as: "text" } } };
  it("shows a pill field's value with the site's word and colour where a rule gave them", () => {
    expect(pillOf(view, "status", "Active")).toEqual({ text: "Active", color: "green" });
    expect(pillOf(view, "status", "Superseded")).toEqual({ text: "Retired", color: "#888", value: "Superseded" });
    expect(pillOf(view, "status", "Odd")).toEqual({ text: "Odd" }); // no rule, no palette: a plain pill
  });
  it("takes the colour the build assigned a value before one picked by hash", () => {
    const view = { display: { tags: { as: "pill", palette: ["#111"], assigned: { a: "#abc" }, values: {} } } };
    expect(pillOf(view, "tags", "a").color).toBe("#abc");
    expect(pillOf(view, "tags", "constructor").color).toBe("#111");
  });
  it("colours a value no rule coloured from the palette, by the value alone, so new values need no config", () => {
    const pick = (v) => palette[fnv1a(v) % palette.length];
    expect(pillOf(view, "tags", "someday-new")).toEqual({ text: "someday-new", color: pick("someday-new") });
    expect(pillOf(view, "tags", "record")).toEqual({ text: "Record", color: pick("record"), value: "record" });
  });
  it("gives one pill per value of a list, and none for an empty one", () => {
    expect(pillsOf(view, "tags", ["a", "b"]).map((p) => p.text)).toEqual(["a", "b"]);
    expect(pillsOf(view, "status", "Active")).toEqual([{ text: "Active", color: "green" }]);
    expect(pillsOf(view, "tags", [])).toEqual([]);
  });
  it("shows no pill for a text field, a field the site didn't list, or a missing value", () => {
    expect(pillOf(view, "when", "always")).toBeNull();
    expect(pillsOf(view, "when", "always")).toBeNull();
    expect(pillOf(view, "title", "x")).toBeNull();
    expect(pillOf(view, "status", null)).toBeNull();
    expect(pillOf(undefined, "status", "Active")).toBeNull();
  });
  it("titles a page with the record's site name, and mantle's when it declares none", () => {
    expect(pageTitle("Browse", { site: { title: "nucleation" } })).toBe("Browse · nucleation");
    expect(pageTitle("Browse", {})).toBe("Browse · mantle");
    expect(pageTitle("Browse", null)).toBe("Browse · mantle");
  });
});

describe("the document page's layout, as the site's views.yaml binds it (ADR-017)", () => {
  const fm = { title: "T", number: 7, status: "Active", date: "2026-01-01", published: "2017", version: 2,
    tags: ["a", "b"], summary: "S", history: [{ version: 1 }] };
  it("puts the bound fields in the header in their order, and every other field but code and title in the facts", () => {
    const view = { document: { header: ["published", "status"], hide: ["version", "history"] } };
    expect(docLayout(view, fm)).toEqual({
      header: [["published", "2017"], ["status", "Active"]],
      facts: [["date", "2026-01-01"], ["tags", ["a", "b"]], ["summary", "S"]] });
  });
  it("leaves out a header field the document doesn't carry", () => {
    expect(docLayout({ document: { header: ["consensus", "status"] } }, fm).header).toEqual([["status", "Active"]]);
  });
  it("opens the facts with the document's scheme, which the export keeps apart from its frontmatter", () => {
    expect(docLayout(undefined, fm, "LIT").facts[0]).toEqual(["scheme", "LIT"]);
  });
  it("lets the layout move the scheme to the header or hide it, like any field", () => {
    expect(docLayout({ document: { header: ["scheme"] } }, fm, "LIT").header).toEqual([["scheme", "LIT"]]);
    expect(docLayout({ document: { hide: ["scheme"] } }, fm, "LIT").facts.map(([k]) => k)).not.toContain("scheme");
  });
  it("names no field of its own: with no layout the header is empty and the facts hold everything but identity", () => {
    const { header, facts } = docLayout(undefined, fm);
    expect(header).toEqual([]);
    expect(facts.map(([k]) => k)).toEqual(["status", "date", "published", "version", "tags", "summary", "history"]);
  });
});

describe("cellValues", () => {
  const view = { name: "LIT", filters: [{ field: "status", label: "Status", values: [] }] };
  const manifest = { terms: [{ field: "tags" }] };
  const col = (name, vocabulary, many = false) => ({ name, vocabulary, many });

  it("leads a term-indexed value to its term page, one link per value of a many-valued cell", () => {
    expect(cellValues(view, col("tags", true, true), "graphs, search", manifest)).toEqual([
      { value: "graphs", href: "#/terms/tags/graphs" }, { value: "search", href: "#/terms/tags/search" }]);
  });

  it("leads a value with no term page to the list filtered to it, where the view has that filter", () => {
    expect(cellValues(view, col("status", true), "Active", manifest)).toEqual([{ value: "Active", href: "#/list/LIT?status=Active" }]);
  });

  it("gives a vocabulary value with neither a term page nor a filter no link", () => {
    expect(cellValues(view, col("urgency", true), "high", manifest)).toEqual([{ value: "high", href: null }]);
  });

  it("leaves a column that holds no vocabulary, and an empty cell, alone", () => {
    expect(cellValues(view, col("published", false), "2020-01-01", manifest)).toBeNull();
    expect(cellValues(view, col("tags", true, true), null, manifest)).toEqual([]);
  });
});

describe("a page's route (ADR-026)", () => {
  const manifest = { views: [], publication: { files: [], queries: {}, pages: [
    { name: "account", title: "The current account", root: "SEC-1" },
    { name: "backlog", title: "Backlog", root: "SEC-2", each: "lead-methods",
      terms: [{ value: "reading", label: "Reading", blurb: "" }] }] } };

  it("names a page, and a page per term by its term", () => {
    expect(parseRoute("#/page/account", manifest)).toEqual({ kind: "page", name: "account", term: null, path: "account.md" });
    expect(parseRoute("#/page/backlog/reading", manifest))
      .toEqual({ kind: "page", name: "backlog", term: "reading", path: "backlog/reading.md" });
  });

  it("refuses a page the site does not show, and a term the page has no page for", () => {
    expect(() => parseRoute("#/page/nope", manifest)).toThrow("no page `nope`; the site's are account, backlog");
    expect(() => parseRoute("#/page/backlog/nope", manifest)).toThrow("page `backlog` has no term `nope`; its terms are reading");
    expect(() => parseRoute("#/page/backlog", manifest)).toThrow("page `backlog` is one page per term of `lead-methods`: name one, such as #/page/backlog/reading");
    expect(() => parseRoute("#/page/account/x", manifest)).toThrow("page `account` takes no term");
  });
});
