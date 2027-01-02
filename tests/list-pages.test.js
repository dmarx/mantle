// tests/list-pages.test.js
// @vitest-environment jsdom
// A scheme's list, a term index, a term's page and a graph view, and a manuscript's contents and chapters: what
// each page is given, shown by the template mantle ships for it (ADR-tmpu7xfp).
import { afterEach, describe, expect, it, vi } from "vitest";
import Chapter from "../templates/chapter.jsx";
import Graph from "../templates/graph.jsx";
import List from "../templates/list.jsx";
import Manuscript from "../templates/manuscript.jsx";
import Term from "../templates/term.jsx";
import Terms from "../templates/terms.jsx";
import { graphPage } from "../src/graph-page.js";
import { listPage, termPage, termsPage } from "../src/list-page.js";
import { manuscripts } from "../src/manuscripts-page.js";
import { parseRoute } from "../src/core/view.js";
import { sitePage } from "../src/site-page.jsx";

const VIEW = {
  name: "LIT", scheme: "LIT", title: "Literature", blurb: "Works.", n: 3, sorts: ["number", "title"],
  display: { status: { as: "pill", values: { Active: { color: "#123456" } } } },
  columns: [{ name: "code", label: "Code", sort: "number" }, { name: "title", label: "Title", sort: "title" }, { name: "status", label: "Status" }, { name: "tags", label: "Tags", vocabulary: true, many: true }, { name: "summary", label: "Summary" }],
  filters: [{ field: "status", label: "Status", values: [{ value: "Active", label: "In force", blurb: "Relied on.", n: 2, offset: 0 }, { value: "Retired", label: "Retired", blurb: "", n: 1, offset: 2 }] }],
};
const MANIFEST = {
  pageSize: 2, shardRows: 100, documentShards: 1, schemes: ["LIT"], views: [VIEW],
  terms: [{ field: "tags", title: "Topics", blurb: "What it is about.", n: 3, values: [{ value: "ice", label: "Ice", blurb: "Frozen.", n: 3, offset: 0 }, { value: "kin", label: "Family", n: 0, offset: 3, code: "LIT-3" }] }],
  graphs: [{ name: "lineage", kind: "outline", title: "Lines", scheme: "LIT", sql: "SELECT 1", counts: [], patterns: [] }],
  repository: { label: "GitHub", source: "https://git.example/" },
};
const ROWS = [{ code: "LIT-1", title: "Ice *cups*", status: "Active", tags: "ice, kin", summary: "See LIT-2 <b>now</b>" }, { code: "LIT-2", title: null, status: "Retired", tags: null, summary: null }];
const db = (answers) => { const asked = []; return { asked, rows: async (q) => { asked.push(q.sql); return answers(q.sql); } }; };

let page;
afterEach(() => page?.leave());
const show = (name, Template, given) => { page = sitePage(name, Template, { show: {} }); page.show(given); return page.node; };
const text = (selector) => [...page.node.querySelectorAll(selector)].map((x) => x.textContent);
const at = (selector, name = "href") => [...page.node.querySelectorAll(selector)].map((x) => x.getAttribute(name));
const list = async (hash, rows = ROWS, manifest = MANIFEST) => show("list", List, await listPage(db(() => rows), parseRoute(hash, manifest), manifest));

describe("a scheme's list", () => {
  it("gives a row's values by their fields' names", async () => {
    const { rows } = await listPage(db(() => ROWS), parseRoute("#/list/LIT", MANIFEST), MANIFEST);
    expect(rows[0].values).toEqual(Object.fromEntries(rows[0].fields.map((f) => [f.name, f.value])));
    expect(rows[0].values.code).toBe(ROWS[0].code);
  });

  it("shows its rows: codes as links, pills, values that lead somewhere, and text that is safe", async () => {
    await list("#/list/LIT");
    expect(text("h1")).toEqual(["Literature LIT"]);
    expect(text("tbody tr:first-child td")).toEqual(["LIT-1", "Ice *cups*", "Active", "ice, kin", "See LIT-2 <b>now</b>"]);
    expect(text("tbody tr:last-child td")).toEqual(["LIT-2", "", "Retired", "", ""]);
    expect(at("tbody tr:first-child a")).toEqual(["#/doc/LIT-1", "#/terms/tags/ice", "#/terms/tags/kin", "#/doc/LIT-2"]);
    expect(at("tbody .pill", "style")).toEqual(["--pill: #123456;", null]);
    expect(at("tbody [title]", "title")).toEqual(["In force: Relied on."]);
  });

  it("links its pages and its columns, which sort the other way when asked again", async () => {
    await list("#/list/LIT");
    expect([at(".pages a"), text(".pages [role=status]")]).toEqual([["#/list/LIT?page=2"], [" Page 1 of 2 · 3 documents "]]);
    expect([at("th a"), at("th", "aria-sort")]).toEqual([["#/list/LIT?dir=desc", "#/list/LIT?sort=title"], ["ascending", "none", null, null, null]]);
    await list("#/list/LIT?sort=title&dir=desc&page=2");
    expect([at(".pages a"), at("th a")]).toEqual([["#/list/LIT?sort=title&dir=desc"], ["#/list/LIT", "#/list/LIT?sort=title"]]);
  });

  it("is filtered by its menu, which says what is picked and what the values mean", async () => {
    const node = await list("#/list/LIT?status=Retired");
    const menu = node.querySelector("#filter");
    expect([menu.selectedOptions[0].textContent, [...menu.options].map((o) => o.textContent)]).toEqual(["Retired · 1", ["All (3)", "In force (Active) · 2", "Retired · 1"]]);
    menu.value = "#/list/LIT?status=Active";
    menu.dispatchEvent(new Event("change", { bubbles: true }));
    expect(location.hash).toBe("#/list/LIT?status=Active");
    expect(text(".legend dt, .legend dd")).toEqual(["In force (Active)", "Relied on.", "Retired", ""]);
  });

  it("says when it has no documents, and shows no menu without a filter", async () => {
    await list("#/list/LIT", [], { ...MANIFEST, views: [{ ...VIEW, n: 0, filters: [] }] });
    expect([text(".pages"), text("#filter, .legend"), text("tbody tr")]).toEqual([[" No documents "], [], []]);
  });
});

describe("a term index", () => {
  it("lists a field's terms, used or not", () => {
    show("terms", Terms, termsPage({ field: "tags" }, MANIFEST));
    expect(text("h1, h1 ~ p")).toEqual(["Topics tags", "What it is about.", "3 documents carry this field, under 1 of its 2 terms."]);
    expect([text("td"), at("td a")]).toEqual([["Ice", "3", "Frozen.", "Family (kin)", "0", ""], ["#/terms/tags/ice", "#/terms/tags/kin"]]);
  });

  it("has a page for each: what it means, then the documents carrying it", async () => {
    const rows = [{ ...ROWS[0], scheme: "LIT" }, { ...ROWS[1], scheme: "OLD" }];
    show("term", Term, await termPage(db(() => rows), { field: "tags", value: "ice", page: 1 }, MANIFEST));
    expect(text("h1, h2, h1 ~ p")).toEqual(["Ice", "A term of Topics.", "Frozen.", "Filed under Ice"]);
    expect(text("tbody tr:first-child td")).toEqual(["LIT-1", "Literature", "Ice *cups*", "Active", "See LIT-2 <b>now</b>"]);
    expect(text("tbody tr:last-child td")).toEqual(["LIT-2", "OLD", "", "Retired", ""]); // of a scheme with no list
    expect([at("tbody a"), at(".pages a")]).toEqual([["#/doc/LIT-1", "#/list/LIT?status=Active", "#/doc/LIT-2", "#/doc/LIT-2"], ["#/terms/tags/ice?page=2"]]);
  });

  it("gives the text of the document that defines one, less its title", async () => {
    show("term", Term, await termPage(db(() => [{ path: "a.md", body: "# LIT-3: Family\n\nWho *raised* you." }]), { field: "tags", value: "kin", page: 1 }, { ...MANIFEST, images: [] }, "https://x.example/data/"));
    expect([text("h1, h1 + p"), text(".definition em"), text(".pages")]).toEqual([["Family kin", "A term of Topics, defined by LIT-3."], ["raised"], [" No documents "]]);
    expect(page.node.querySelector(".definition h1")).toBe(null);
  });
});

describe("a graph view", () => {
  it("shows the query's rows laid out, and the query", async () => {
    window.__mantle = {};
    show("graph", Graph, { ...await graphPage(db(() => []), { name: "lineage" }, MANIFEST), ms: 4 });
    expect([text("article.body.graph h1").length, text(".how summary"), text(".how pre")]).toEqual([1, ["0 rows from one query, run in your browser in 4 ms — the SQL"], ["SELECT 1"]]);
    expect(window.__mantle.graph.name).toBe("lineage");
  });
});

describe("a manuscript", () => {
  const INDEX = { dir: "ms", field: "tags", works: [{ work: "ice", label: "On ice", blurb: "A book.", chapters: [{ slug: "1", title: "One", words: 1200 }, { slug: "2", title: "Two", words: 5 }] }] };
  const works = (chapter = "Some *text*.") => {
    vi.stubGlobal("fetch", async (url) => (String(url).endsWith(".json") ? { ok: true, json: async () => INDEX } : chapter ? { ok: true, text: async () => chapter } : { ok: false, status: 404 }));
    return manuscripts("https://x.example/data/", () => { throw new Error("no engine is needed"); });
  };
  afterEach(() => vi.unstubAllGlobals());

  it("opens on its contents", async () => {
    const { template, title, given } = await works().pageOf({ work: "ice", chapter: null }, MANIFEST);
    expect([template, title]).toEqual(["manuscript", "On ice"]);
    show(template, Manuscript, given);
    expect(text("h1, .blurb, li, ol + p")).toEqual(["On ice", "A book.", "One 1,200 words", "Two 5 words", "The documents in this work: tags: ice."]);
    expect(at("a")).toEqual(["#/list", "#/manuscript/ice/1", "#/manuscript/ice/2", "#/terms/tags/ice"]);
  });

  it("has a page for each chapter, titled by its text or its name, with the ones either side", async () => {
    const { template, title, given } = await works().pageOf({ work: "ice", chapter: "2" }, { ...MANIFEST, images: [] });
    expect([template, title]).toEqual(["chapter", "Two · On ice"]);
    show(template, Chapter, given);
    expect([text("h1"), text("article em"), text("nav a"), at("a")]).toEqual([["Two"], ["text"], ["← One"], ["#/manuscript/ice", "https://git.example/ms/ice/2.md", "#/manuscript/ice/1"]]);
    page.leave();
    show("chapter", Chapter, (await works("# Its own\n").pageOf({ work: "ice", chapter: "1" }, { ...MANIFEST, images: [] })).given);
    expect(text("h1")).toEqual(["Its own"]);
  });

  it("says which chapter couldn't be fetched", () => expect(works(null).pageOf({ work: "ice", chapter: "1" }, MANIFEST)).rejects.toThrow("chapter `1` of `ice` could not be fetched: HTTP 404"));
});
