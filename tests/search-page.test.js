// tests/search-page.test.js
// @vitest-environment jsdom
// The search page (src/search-page.jsx): what it shows for an answer, and that it stays itself from one search
// to the next, so a menu being ticked keeps its place.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { node, leave, show } from "../src/search-page.jsx";
import { parseSearch } from "../src/core/search-route.js";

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
