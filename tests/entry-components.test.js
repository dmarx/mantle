// tests/entry-components.test.js
// @vitest-environment jsdom
// The components a template shows an entry of the record with (src/components/entry.tsx): on a document's page,
// in a list, and in a file mantle writes.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Backlinks, Body, EntryLinks, Entries, Entry, Field, Fields, Label, Relations, Markdown, Source, Title, Value, useEntry, useRow } from "../src/components/index.tsx";
import { Surface } from "../src/components/page.ts";
import { documentOf } from "../src/core/document.js";
import { sitePage } from "../src/site-page.jsx";

const surface = { doc: (code) => `#/doc/${code}`, Text: ({ children }) => children };
const row = (node) => renderToStaticMarkup(h(Surface, { value: surface }, node)).replace(/ data-doc="[^"]*"/g, "");
const ROWS = [{ code: "CLAIM-1", title: "Ice", status: "Proposed", n: 3, warrant: null }, { code: "CLAIM-2", title: "Snow", status: null, n: 0, warrant: "empirical" }];
const ICE = '<a href="#/doc/CLAIM-1">CLAIM-1</a>';

describe("an entry in a row", () => {
  it("is its code, title and status, as far as the row has them", () => {
    expect(row(h(Entry, { of: ROWS[0] }))).toBe(`${ICE} — Ice <em>(Proposed)</em>`);
    expect(row(h(Entry, { of: "CLAIM-1" }))).toBe(ICE);
  });

  it("is what the components inside it are about", () => {
    expect(row(h(Entries, { of: ROWS }, (r) => [h(Title, { key: 1 }), ": ", r.n, h(Field, { key: 2, name: "warrant" })]))).toBe("<ul><li>Ice: 3</li><li>Snow: 0empirical</li></ul>");
    expect(row(h(Entry, { of: ROWS[0] }, h("b", null, h(Entry))))).toBe(`<b>${ICE} — Ice <em>(Proposed)</em></b>`);
  });

  it("is listed, or named in a sentence, and a list of none says so", () => {
    expect(row(h(Entries, { of: ["CLAIM-1"] }))).toBe(`<ul><li>${ICE}</li></ul>`);
    expect([row(h(Entries, { of: [] })), row(h(Entries, { of: [], empty: "None yet." }))]).toEqual(["<ul><li>None.</li></ul>", "<ul><li>None yet.</li></ul>"]);
    expect(row(h(EntryLinks, { of: ["CLAIM-1", ROWS[1]] }))).toBe(`${ICE}, <a href="#/doc/CLAIM-2">CLAIM-2</a>`);
  });

  it("refuses what it can't show, and says what it has", () => {
    expect(() => row(h(Entry, { of: ROWS[0] }, h(Field, { name: "warant" })))).toThrow('<Field name="warant" />: the row does not have it; it has code, title, status, n, warrant');
    expect(() => row(h(Entry, { of: ROWS[0] }, h(Body)))).toThrow("there is no Body here");
    expect(() => row(h(Entries, { of: ROWS }, h(Title)))).toThrow("<Entries> takes a function that shows one row, as {(row) => …}");
    expect(() => row(h(Title))).toThrow("there is no entry here");
    expect(() => row(h(Entry))).toThrow("<Entry /> needs `of`");
    expect(() => row(h(Entry, { of: "CLAIM-1" }, h(Title)))).toThrow("<Title /> has no title to show: the entry around it has only code");
    expect(() => row(h(Entry, { of: ROWS[0] }, h(Source)))).toThrow("there is no Source here");
    for (const Part of [Value, Label]) expect(() => row(h(Entry, { of: ROWS[0] }, h(Part, { of: { name: "status", value: "x" } })))).toThrow("for a query's row, use <Field name");
    expect(() => row(h(Markdown, null, "see ", h("b", null, "this")))).toThrow("<Markdown> takes text, and was given an element");
  });

  it("goes in the element the template names, with its attributes, and in none where it names none", () => {
    expect(row(h(Entry, { of: ROWS[0] }, h(Title, { as: "h2", className: "big" }), h(Field, { name: "status", as: "td" }), h(Field, { name: "n", title: "how many" })))).toBe('<h2 class="big">Ice</h2><td>Proposed</td><span title="how many">3</span>');
    expect(row(h(Entry, { of: { title: null } }, h(Title, { as: "h2" })))).toBe("");
    expect(row(h(Entries, { of: ["CLAIM-1"], as: "ol", className: "mine" }))).toBe(`<ol class="mine"><li>${ICE}</li></ol>`);
  });

  it("is data inside it by useRow(), where useEntry() is the page's", () => {
    const N = () => useRow().n;
    const Code = () => useEntry().code;
    expect(row(h(Entry, { of: ROWS[0] }, h(N)))).toBe("3");
    expect(() => row(h(Entry, { of: ROWS[0] }, h(Code)))).toThrow("useRow() gives the row");
    expect(() => row(h(N))).toThrow("useRow() is for a component inside <Entry of={row}>");
  });
});

describe("a part of a page that is about no entry", () => {
  let page;
  const show = (Template, given) => { page = sitePage("home", Template, { show: {} }); page.show(given); return page.node.innerHTML; };
  afterEach(() => page?.leave());

  it("is its text, and a link to its file where it has one", () => {
    const draw = { body: (n) => n.append("B") };
    expect(show(() => [h(Body, { key: 1, as: "article" }), h(Source, { key: 2, rel: null })], { source: { href: "x", label: "GitHub", path: "a.md" }, draw })).toBe('<article class="body">B</article><a class="source-link" href="x" target="_blank" title="a.md">Source on GitHub</a>');
    expect(show(() => h(Source), { source: null, draw })).toBe("");
    expect(() => show(() => useEntry().code, { draw })).toThrow("there is no entry here");
  });
});

describe("the entry a page is about", () => {
  const MANIFEST = { views: [{ name: "LIT", scheme: "LIT", title: "Literature", document: { header: ["status"], hide: ["secret"] } }], labels: { LIT: { year: "Year", venue: "Venue", extends: "Extends", extended_by: "Extended by" } } };
  const LINKS = [["extends", "extends", "Extends", "LIT-2"], ["extends", "extended_by", "Extended by", "LIT-3"], ["cites", null, undefined, "ADR-1"]]
    .map(([relation, reading, label, other]) => ({ relation, reading, label, other, other_title: "" }));
  const draw = { value: (n, f) => n.append(`${f.name}=${f.value}`), label: (n, x) => n.append(x.label) };
  const DOC = { code: "LIT-1", title: "Ice", scheme: "LIT", path: "a.md", frontmatter: JSON.stringify({ status: "Read", year: 2001, secret: 1 }) };
  let page;
  const show = (Template) => { page = sitePage("document", Template, { show: {} }); page.show({ ...documentOf(DOC, LINKS, MANIFEST), draw }); return page.node.innerHTML.replace(/ data-doc="[^"]*"/g, ""); };
  afterEach(() => { page?.leave(); vi.restoreAllMocks(); });

  it("gives a field by its name, one views.yaml hides included, and nothing for one it lacks", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(show(() => ["status", "secret", "venue"].map((name) => h(Field, { key: name, name })))).toBe("<span>status=Read</span><span>secret=1</span>");
    expect(warn).not.toHaveBeenCalled();
    show(() => h(Field, { name: "yaer" }));
    expect(warn.mock.calls[0][0]).toBe("the template asks for the field `yaer`, which LIT does not declare; it declares year, venue, extends, extended_by");
  });

  it("shows its fields and relations as mantle does, or your own way", () => {
    expect(show(() => h(Fields))).toBe('<dl class="facts"><dt>scheme</dt><dd>scheme=LIT</dd><dt>Year</dt><dd>year=2001</dd></dl>');
    expect(show(() => h(Fields, { in: "header" }, (f) => h(Label, { of: f })))).toBe("<span>status</span>");
    expect(show(() => h(Relations, { only: "extended_by" }))).toBe('<h3 data-reading="extended_by">Extended by</h3><ul><li><a href="#/doc/LIT-3">LIT-3</a></li></ul>');
    expect(show(() => h(Relations, { except: "extended_by" }, (r) => `${r.label}: ${r.links.length}`))).toBe("Extends: 1");
    expect(show(() => [h(Fields, { key: 1, className: "mine", id: "f" }), h(Relations, { key: 2, only: "extends", as: "nav", className: "mine" }, (r) => r.label), h(Backlinks, { key: 3, className: "mine" }, (l) => l.code)])
      .replace(/<dt>.*<.dd>/, "")).toBe('<dl class="mine" id="f"></dl><nav class="mine">Extends</nav><ul class="mine"><li>ADR-1</li></ul>');
    expect(show(() => h(Fields, { in: "header", className: "mine" }, (f) => f.name))).toBe('<div class="mine">status</div>');
    expect(show(() => h(Relations, { only: "venue", className: "mine" }))).toBe("");
    expect(show(() => h(Backlinks))).toBe('<ul><li><span class="rel">cites</span><a href="#/doc/ADR-1">ADR-1</a></li></ul>');
  });

  it("gives each value by its field's name, one views.yaml hides included", () => {
    expect(show(() => { const { status, year, secret, venue } = useEntry().values; return [status, year, secret, venue === undefined].join(); })).toBe("Read,2001,1,true");
  });

  it("gives way to a row inside it", () => {
    expect(show(() => [useEntry().code, h(Entries, { key: 1, of: ["LIT-2"] })])).toBe('LIT-1<ul><li><a href="#/doc/LIT-2">LIT-2</a></li></ul>');
  });
});
