// tests/site-pages.test.js
// @vitest-environment jsdom
// The pages every site has, as mantle ships them (templates/, ADR-tmpu7xfp): what search shows for an answer, and that it
// stays itself from one search to the next, so a menu being ticked keeps its place; and what Browse lists.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Browse from "../templates/browse.jsx";
import Search from "../templates/search.jsx";
import { sitePage } from "../src/site-page.jsx";
import { browseOf } from "../src/core/browse.js";
import { parseSearch } from "../src/core/search-route.js";

const { node, leave, show } = sitePage("search", Search, { show: {} });
const value = (v, label = v) => ({ value: v, label, n: 1200 });
const FILTERS = [
  { field: "scheme", label: "Kind", values: [value("LIT", "Literature"), value("NOTE", "Notes"), value("ADR", "Decisions")] },
  { field: "tags", label: "Topic", values: Array.from({ length: 13 }, (_, i) => value(`t${i}`)) },
  { field: "empty", label: "Nothing", values: [] },
];
const ANSWER = { total: 12, pages: 2, ids: [5], ms: 3.2, bytes: 1500, results: [["LIT-1", "Ice <cups>", 0.51234], ["NOTE-2", "Growth", 0.4]] };
const open = (hash, more = {}) => { location.hash = hash; show({ state: parseSearch(hash), filters: FILTERS, answer: ANSWER, title: null, talk: false, ...more }); };
const $ = (selector) => node.querySelector(selector);
const tick = (v) => $(`input[value="${v}"]`);
const menu = (field) => $(`details[data-filter="${field}"]`);

beforeEach(() => document.body.replaceChildren(node));
afterEach(leave);

describe("the search page", () => {
  it("lists an answer's documents, and the pages either side", () => {
    open("#/search?q=ice&scheme=LIT&page=2");
    expect($("h1").textContent).toBe("Results for “ice”");
    expect($("ol").start).toBe(11);
    expect([...$("ol").children].map((li) => li.textContent)).toEqual(["LIT-1Ice <cups> 0.512 similar", "NOTE-2Growth 0.400 similar"]);
    expect($("li .more").getAttribute("href")).toBe("#/search?like=LIT-1");
    expect([...node.querySelectorAll("nav")].map((n) => n.textContent)).toEqual(Array(2).fill("Previous Page 2 of 2 · 12 documents "));
    expect($("a[rel=prev]").getAttribute("href")).toBe("#/search?q=ice&scheme=LIT");
  });

  it("says what to do before anything is asked, and why nothing was found", () => {
    open("#/search?near=ADR-1&hops=1", { answer: null });
    expect(node.textContent).toContain("search within 1 link of ADR-1");
    expect($(".chip").textContent).toBe("Within 1 link2 links of ADR-1 ×");
    open("#/search?q=zz", { answer: { ...ANSWER, total: 0, ids: [], results: [] } });
    expect(node.textContent).toContain("None of the query's words are in the model's vocabulary.");
  });

  it("offers a menu per field that has values, called by what is picked in it", () => {
    open("#/search?q=ice&scheme=NOTE&scheme=LIT&tags=t1&tags=t2&tags=t3");
    expect([...node.querySelectorAll("summary")].map((s) => s.textContent)).toEqual(["Kind: Literature, Notes", "Topic: 3 picked"]);
    expect(menu("scheme").querySelector("input[type=search]")).toBe(null);
    expect(menu("scheme").querySelector("label").title).toBe("LIT");
  });

  it("searches again at a tick, from the first page, with the values in the menu's order", () => {
    open("#/search?q=ice&scheme=NOTE&page=2");
    tick("LIT").click();
    expect(location.hash).toBe("#/search?q=ice&scheme=LIT&scheme=NOTE");
    menu("scheme").querySelector(".clear").click();
    expect(location.hash).toBe("#/search?q=ice");
  });

  it("adds a second tick to the first before the first one's results are in", () => {
    open("#/search?q=ice");
    tick("LIT").click();
    tick("t4").click();
    expect(location.hash).toBe("#/search?q=ice&scheme=LIT&tags=t4");
    expect([tick("LIT").checked, tick("t4").checked]).toEqual([true, true]);
  });

  it("keeps an open menu, its focus and its narrowing when the results come", () => {
    open("#/search?q=ice");
    const was = menu("tags");
    was.open = true;
    const find = was.querySelector("input[type=search]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(find, "T1");
    find.dispatchEvent(new Event("input", { bubbles: true }));
    expect([...was.querySelectorAll("li:not([hidden]) span:first-of-type")].map((s) => s.textContent)).toEqual(["t1", "t10", "t11", "t12"]);
    tick("t10").focus();
    tick("t10").click();
    open(location.hash);
    expect(menu("tags")).toBe(was);
    expect([was.open, document.activeElement, find.value]).toEqual([true, tick("t10"), "T1"]);
  });

  it("takes what the address says over what was ticked", () => {
    open("#/search?q=ice");
    tick("LIT").click();
    open("#/search?q=ice&scheme=ADR");
    expect([tick("LIT").checked, tick("ADR").checked]).toEqual([false, true]);
  });

  it("closes a menu at a click elsewhere, and at Escape", () => {
    open("#/search?q=ice");
    const m = menu("scheme");
    m.open = true;
    m.querySelector("ul").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(m.open).toBe(true);
    $("h1").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(m.open).toBe(false);
    m.open = true;
    tick("LIT").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect([m.open, document.activeElement]).toEqual([false, m.querySelector("summary")]);
  });

  it("throws what the drawing threw, and can be shown again", () => {
    expect(() => show({ state: parseSearch("#/search?q=x"), filters: null, answer: null })).toThrow();
    leave();
    open("#/search?q=ice");
    expect($("h1").textContent).toContain("ice");
  });
});

describe("Browse", () => {
  const MANIFEST = {
    views: [{ name: "LIT", scheme: "LIT", title: "Literature", blurb: "Works", n: 3, filters: [] }, { name: "DOC", scheme: "DOC", title: "Docs", blurb: "", n: 1 }, { name: "ADR", scheme: "ADR", title: "Decisions", blurb: "", n: 0 }],
    docs: { scheme: "DOC" },
    graphs: [{ kind: "chain", name: "lineage", title: "Lines", scheme: "LIT" }],
    publication: { pages: [{ name: "a b", title: "One", list: "lines" }, { name: "line", title: "Line", list: "inline", each: "lines", terms: [{ value: "x", label: "X" }, { value: "y", label: "Y" }] },
      { name: "work", title: "Work", list: "lines", each: "works", terms: [{ value: "w", label: "W" }] }, { name: "hidden", title: "Hidden", list: "none" }] },
    terms: [{ field: "tags", title: "Topics", n: 9, values: [{ n: 2 }, { n: 0 }] }],
  };
  const page = sitePage("browse", Browse, { show: {} });
  afterEach(page.leave);
  const text = (selector) => [...page.node.querySelectorAll(selector)].map((x) => x.textContent);

  it("lists what the site has, each part linked", () => {
    page.show(browseOf(MANIFEST, [{ work: "w", label: "Will", chapters: [{ words: 1000 }, { words: 234 }] }]));
    expect(text("h1, h2")).toEqual(["Record", "Lines and outlines", "Pages", "Terms", "Manuscripts"]);
    expect(text(".kinds .title")).toEqual(["Literature", "Decisions"]); // not the docs, which are beside the record
    expect(page.node.querySelector("[data-view=ADR]").className).toBe("empty");
    expect(text("ul.pages > li")).toEqual(["One", "Line: X, Y", "Work 1W"]);
    expect([...page.node.querySelectorAll("ul.pages a")].map((a) => a.getAttribute("href"))).toEqual(["#/page/a%20b", "#/page/line/x", "#/page/line/y", "#/page/work/w"]);
    expect(text("[data-terms=tags] td")).toEqual(["Topics", "tags", "1", "9"]);
    expect(text("ul.manuscripts li")).toEqual(["Will 2 chapters, 1,234 words"]);
  });

  it("leaves out what the site has none of", () => {
    page.show(browseOf({ views: [] }));
    expect(text("h1, h2")).toEqual(["Browse"]);
  });

  it("refuses another page's hook by name", () => {
    expect(() => sitePage("browse", Search, { show: {} }).show(browseOf({ views: [] }))).toThrow("useSearch() is for the search page's template");
  });
});
