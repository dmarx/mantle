// tests/header.test.js
// @vitest-environment jsdom
// The header above every page: as the build writes it, as React takes it over, and what its box does.
import { renderToString } from "react-dom/server";
import { createElement as h } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Header from "../templates/header.jsx";
import { Markdown } from "../src/components/index.jsx";
import { headerOf } from "../src/core/header.js";
import { parseSearch } from "../src/core/search-route.js";
import { HeaderPage, takeOver } from "../src/header-page.jsx";
import { headerState } from "../src/header.js";

const SITE = headerOf({ site: { title: "Nuc" }, docs: {} }, { search: true });
const settle = () => new Promise((r) => setTimeout(r, 20));
let bar, store, here, soon, preload;
const $ = (selector) => bar.querySelector(selector);
const type = (q) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call($("[name=q]"), q); $("[name=q]").dispatchEvent(new Event("input", { bubbles: true })); };
const search = () => $("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

beforeEach(() => {
  location.hash = "";
  here = { kind: "views" };
  soon = vi.fn();
  preload = vi.fn(async (on) => on(1e6, 2e6));
  bar = document.createElement("header");
  bar.innerHTML = renderToString(h(HeaderPage, { Template: Header, site: SITE }));
  document.body.replaceChildren(bar);
  store = headerState({ searcher: async () => ({ preload }), route: () => here, soon });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { expect(console.error).not.toHaveBeenCalled(); vi.restoreAllMocks(); }); // React says there what differs from what the build wrote
const take = async (pressed = false) => { takeOver(bar, { Template: Header, site: SITE, store, pressed: () => pressed }); await settle(); };

describe("the header", () => {
  it("is written whole by the build, and left out of a site without search", () => {
    expect([...bar.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Nuc", "Docs", "Record"]);
    expect($("#search button").textContent).toBe("Search");
    expect(renderToString(h(HeaderPage, { Template: Header, site: { ...SITE, search: false } }))).not.toContain("form");
  });

  it("is the same elements once React has it, and says which part the reader is in", async () => {
    const [brand, box] = [$(".brand"), $("[name=q]")];
    await take();
    expect([$(".brand") === brand, $("[name=q]") === box]).toEqual([true, true]);
    store.at("record", here);
    await settle();
    expect($("[aria-current]").textContent).toBe("Record");
  });

  it("keeps what was typed, chosen and asked before React had it", async () => {
    $("[name=q]").value = "ice";
    $("[name=engine]").value = "bm25";
    await take(true);
    expect([$("[name=q]").value, $("[name=engine]").value, location.hash]).toEqual(["ice", "bm25", "#/search?engine=bm25&q=ice"]);
  });

  it("keeps the engine an address asked for, when its page is shown first", async () => {
    store.change({ q: "ice", engine: "bm25" });
    await take();
    expect([$("[name=q]").value, $("[name=engine]").value]).toEqual(["ice", "bm25"]);
  });

  it("starts the index when the reader is in the box, and says how far it is", async () => {
    let arrive;
    preload.mockImplementation((on) => { on(1e6, 2e6); return new Promise((r) => { arrive = r; }); });
    await take();
    $("[name=q]").focus();
    await settle();
    expect([soon.mock.calls.length, $("#busy").hidden, $("#busy").textContent, $("form").className]).toEqual([1, false, "index 1.0 / 2.0 MB", "busy"]);
    arrive();
    await settle();
    expect([$("#busy").hidden, $("form").className]).toEqual([true, ""]);
  });

  it("searches near a document when asked, and forgets that on another kind of page", async () => {
    await take();
    here = { kind: "doc", code: "LIT-1" };
    store.at("record", here);
    await settle();
    $("#near-here input").click();
    here = { kind: "doc", code: "LIT-2" };
    store.at("record", here);
    await settle();
    expect([$("#near-here").textContent, $("#near-here input").checked]).toEqual([" within 2 links of LIT-2", true]);
    type(" snow ");
    search();
    expect(location.hash).toBe("#/search?q=snow&near=LIT-2");
    store.at(null, { kind: "search" });
    await settle();
    expect($("#near-here")).toBe(null);
  });

  it("asks the same search of another engine, and keeps its filters for another question", async () => {
    here = { kind: "search", state: parseSearch("#/search?q=ice&scheme=LIT&page=2") };
    store.change({ q: "ice" });
    await take();
    Object.assign($("[name=engine]"), { value: "hybrid" }).dispatchEvent(new Event("change", { bubbles: true }));
    expect(location.hash).toBe("#/search?engine=hybrid&q=ice&scheme=LIT");
    type("snow");
    search();
    expect(location.hash).toBe("#/search?q=snow&scheme=LIT");
  });

  it("is drawn again when something changed it before React had it, and the page is left alone", async () => {
    const failed = vi.fn();
    window.addEventListener("error", failed);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    $("[name=q]").value = "ice";
    for (const a of bar.querySelectorAll("nav a")) a.innerHTML = "<font>Parcourir</font>"; // as a page's translation does
    await take();
    window.removeEventListener("error", failed);
    expect(failed).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("drawn again"));
    expect([...bar.querySelectorAll("nav a")].map((a) => a.textContent)).toEqual(["Docs", "Record"]);
    expect($("[name=q]").value).toBe("ice");
  });

  it("goes back to what the build wrote when its template fails in the browser, and still searches", async () => {
    const failed = vi.fn();
    window.addEventListener("error", failed);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const Broken = () => { if (store.get().part) throw new Error("no such thing"); return h(Header); };
    takeOver(bar, { Template: Broken, site: SITE, store, pressed: () => false });
    await settle();
    store.at("record", here);
    await settle();
    window.removeEventListener("error", failed);
    expect(failed).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("no such thing"));
    expect([...bar.querySelectorAll("nav a")].map((a) => a.textContent)).toEqual(["Docs", "Record"]);
    $("[name=q]").value = "snow";
    search();
    expect(location.hash).toBe("#/search?q=snow");
  });

  it("can't show the record's text, which isn't read yet, and says so", () => {
    expect(() => renderToString(h(HeaderPage, { Template: () => h(Markdown, null, "*a*"), site: SITE }))).toThrow("the header is written before the record is read");
  });
});
