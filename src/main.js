// src/main.js
// The page: render the route in the hash, which is the front page, the list of views, a
// page of one view (a scheme's documents, as views.yaml declares), a term
// index or one of its terms (terms-page.js), one
// document with its links both ways, or a search (#/search…). Lists and documents are queries over the record's
// Parquet files, run by DuckDB, which starts the first time one is shown;
// the list of views needs only the manifest.
// Search (search.js): an int8 index downloaded once per visit
// (started when the search bar is focused or a search is shown) and scored
// in plain JS. Nothing is rendered ahead of time. Readiness is declared on
// <main data-render-state>, and every failure is written into the page.
import { connect } from "./engine.js";
import { connect as connectSearch } from "./search.js";
import { renderField, renderMarkdown } from "./core/markdown.js";
import { ENGINES, emptyReason, parseSearch, searchHref, searchOptions, talkHref } from "./core/search-route.js";
import { chainMarkdown, outlineMarkdown } from "./core/graph-layout.js";
import { plainRow } from "./core/plain.js";
import { codeTitle, docLink, el, named, sourceLink } from "./dom.js";
import { renderViews } from "./browse-page.js";
import { followAnchors, shower, showMarkdown } from "./safe-html.js";
import { filterMenus, restoreFilter } from "./search-filters.js";
import { pageRecord } from "./page-record.js";
import { renderTalk } from "./talk-page.js";
import { once } from "./core/once.js";
import { besideCited, documentGraph } from "./document-graph.js";
import { nameNote, valueNotes } from "./field-note.js";
import { linkHovers } from "./link-hover.js";
import { manuscripts } from "./manuscripts-page.js";
import { hubCode, hubLinks } from "./core/hub.js";
import { termHref } from "./core/terms.js";
import { definedTerms, renderTerm, renderTermIndex, termLinks } from "./terms-page.js";
import { groupLinks } from "./core/links.js";
import { withoutTitle } from "./core/compose.js";
import { atFront, cellValues, docLayout, docQuery, graphNamed, graphQueries, linksQuery, listHref, listQuery, pageTitle, parseRoute, partOf, pillsOf, siteTitle, viewNamed } from "./core/view.js";

const main = document.querySelector("main");
const content = document.querySelector("#content");
const timings = {};
window.__mantle = { timings, route: null };
const mark = (name) => { timings[name] ??= Math.round(performance.now()); };

function fail(why) {
  main.dataset.renderState = "error";
  main.dataset.reason = String(why?.message ?? why);
  leaving?.();
  leaving = null;
  content.replaceChildren(); // what the route before showed is not this one's answer
  const box = document.querySelector("#status");
  box.setAttribute("role", "alert");
  box.textContent = `This page could not be shown: ${main.dataset.reason}`;
}
window.addEventListener("error", (e) => fail(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => fail(e.reason));

// `?data=data10` reads another data directory (the scale test's copies).
const dir = new URLSearchParams(location.search).get("data") ?? "data";
if (!/^data\w*$/.test(dir)) throw new Error(`data directory \`${dir}\` is not one this page reads`);
const dataURL = new URL(`${dir}/`, location.href);
const templates = once(() => import(new URL(__TEMPLATES__, location.href).href)); // template-page.jsx, a file of its own
let leaving = null; // takes down what the page shown is running, where it is a template
const works = manuscripts(dataURL, () => engine());

// A field's values as the pills the site configured (ADR-016), or null when the field
// isn't pills. The colour goes in through setProperty, so a views.yaml value can only
// ever be a CSS value.
function pillNodes(view, field, value) {
  const pills = pillsOf(view, field, value);
  if (!pills) return null;
  return pills.map((pill) => {
    const node = el("span", { class: "pill", "data-value": pill.value ?? pill.text, ...(pill.value ? { title: pill.value } : {}) }, pill.text);
    if (pill.color) { node.classList.add("colored"); node.style.setProperty("--pill", pill.color); }
    return node;
  });
}
// A cell's vocabulary values, each a link where it leads (cellValues): pills when the site shows
// the field as pills, else the values comma-separated. A value that leads nowhere is not a link.
function linkedValues(view, field, values) {
  const pills = pillNodes(view, field, values.map((x) => x.value));
  const nodes = [];
  values.forEach((x, i) => {
    if (i && !pills) nodes.push(document.createTextNode(", "));
    const shown = pills?.[i] ?? el("span", { "data-value": x.value }, x.value);
    if (!x.href) { nodes.push(shown); return; }
    const a = el("a", { href: x.href, ...(x.href.startsWith("#/terms/") ? { "data-term": x.value } : {}) });
    a.append(shown);
    nodes.push(a);
  });
  return nodes;
}
// A field's value as a document's page shows it when it is neither pills nor links: inline markdown, each
// value of a described vocabulary in an element of its own, for its note (field-note.js).
function plainValues(value, field, scheme, manifest) {
  const html = (v) => { const span = el("span"); span.innerHTML = renderField(v, manifest.schemes); return span; }; // safe HTML
  // A record, or a list of them, renders whole: one list (renderField), never a list per entry.
  const records = typeof value === "object" && (!Array.isArray(value) || value.some((v) => typeof v === "object" && v !== null));
  if (!manifest.meanings?.fields[scheme]?.[field] || value === null || records) return [...html(value).childNodes];
  return [value].flat().flatMap((v, i) => {
    const span = html(v);
    span.dataset.value = String(v);
    return i ? [", ", span] : [span];
  });
}
// The pages about one term, linked to each other above whichever of them is shown (ADR-028):
// its manuscript, its defining document, its per-term pages and its documents. The one shown is current.
async function hubStrip(route, manifest) {
  const ix = await works.index().catch(() => null); // a site with no manuscripts still links the rest
  const code = hubCode(route, manifest, ix);
  const hub = code && hubLinks(code, manifest, ix);
  if (!hub || hub.links.length < 2) return [];
  const here = window.location.hash.split("?")[0];
  const nav = el("nav", { class: "hub", "aria-label": `Pages about ${hub.label}` });
  nav.append(el("span", { class: "rel" }, hub.label));
  for (const l of hub.links) {
    const current = l.href === here; // a chapter keeps "Read" live: it leads back to the contents
    nav.append(el("a", { href: l.href, "data-hub": l.kind, ...(l.kind === "doc" ? { "data-doc": l.label } : {}), ...(current ? { "aria-current": "page" } : {}) }, l.label));
  }
  return [nav];
}
// A composition the site shows (ADR-026): laid out when the site was built, by the code that writes the
// record's markdown files, and rendered by the page's one markdown pipeline, which routes its codes.
async function renderPage({ name, term, path }, manifest) {
  const page = manifest.publication.pages.find((p) => p.name === name);
  const article = el("article", { class: "body page" });
  const file = page.template ? path.replace(/\.md$/, ".json") : path;
  const r = await fetch(new URL(`pages/${file}`, dataURL));
  if (!r.ok) throw new Error(`pages/${file}: HTTP ${r.status}`);
  let leave = null;
  if (page.template) {
    // A template (ADR-tmptpl01): React, over the rows and passages the build found it reads.
    const [data, { mount }] = await Promise.all([r.json(), templates()]);
    const base = new URL("images/", dataURL);
    leave = await mount(article, { template: page.template, data, base, show: shower(page.template, manifest, base) });
    followAnchors(article);
  } else {
    // Its passages' links and images were written from the repository's root (scripts/publish.mjs).
    showMarkdown(article, await r.text(), manifest, dataURL, "");
  }
  const source = sourceLink(term !== null ? page.terms.find((t) => t.value === term).source : page.source, manifest);
  // The composition's root title is the page's h1; one with no heading may write its own, or have none.
  const heading = article.querySelector("h1")?.textContent.trim() || page.title || name;
  // On the front page the link to its file is a footnote, after the page, not the first thing read.
  const shown = besideCited(engine, article, manifest.docGraph?.pages?.[name], manifest);
  return { title: heading, nodes: atFront(location.hash) ? [shown, ...source] : [...source, shown], leave };
}

// The front page when it is a file of the repository, its README unless views.yaml's `home` says
// otherwise (ADR-031): published as written.
async function renderHome({ path }, manifest) {
  const r = await fetch(new URL(`home/${path.split("/").map(encodeURIComponent).join("/")}`, dataURL));
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const article = showMarkdown(el("article", { class: "body page home" }), await r.text(), manifest, dataURL, path);
  return { title: "", nodes: [article, ...sourceLink(path, manifest)] };
}

// A chain or a pattern outline (ADR-010): the view's SQL, compiled from the record's configuration at build
// time, run here over the three graph files, and laid out as the markdown luria writes for the same view.
async function renderGraph(db, { name }, manifest) {
  const view = graphNamed(manifest, name);
  const q = graphQueries(view);
  const loading = performance.now();
  for (const step of q.load) await db.rows(step);
  const started = performance.now();
  const rows = (await db.rows(q.rows)).map(plainRow);
  const counts = [];
  for (const c of q.counts) counts.push(Number((await db.rows(c))[0].n));
  const ms = Math.round(performance.now() - started);
  window.__mantle.graph = { name, rows: rows.length, queryMs: ms, loadMs: Math.round(started - loading) };
  const link = (code) => `#/doc/${encodeURIComponent(code)}`;
  const md = view.kind === "chain" ? chainMarkdown(view, rows, { link }) : outlineMarkdown(view, rows, counts, { link });
  window.__mantle.graph.markdown = md; // check-graph.mjs --url compares it with the same view run in Node
  const article = el("article", { class: "body graph" });
  article.innerHTML = renderMarkdown(md, manifest.schemes);
  const how = el("details", { class: "how" });
  how.append(el("summary", {}, `${rows.length} rows from one query, run in your browser in ${ms} ms — the SQL`),
    el("pre", {}, [view.sql, ...(view.counts ?? [])].join(";\n\n")));
  return { title: view.title, nodes: [article, how] };
}

async function renderList(db, state, manifest) {
  const view = viewNamed(manifest, state.view);
  const query = listQuery(state, manifest);
  const { total, pages } = query;
  const rows = total ? await db.rows(query) : [];
  // The record's own label and blurb for a filterable value, shown as the cell's tooltip.
  const meaning = new Map(view.filters.map((f) => [f.field, new Map(f.values.map((v) => [v.value, v]))]));

  // One filter at a time: each is its own ranked copy.
  const filter = el("select", { id: "filter", "aria-label": "Filter" });
  filter.append(el("option", { value: "" }, `All (${view.n})`));
  for (const f of view.filters) {
    const group = el("optgroup", { label: f.label });
    for (const v of f.values) {
      const o = el("option", { value: JSON.stringify([f.field, v.value]) }, `${named(v)} · ${v.n}`);
      if (state.filter?.field === f.field && state.filter.value === v.value) o.selected = true;
      group.append(o);
    }
    filter.append(group);
  }
  filter.addEventListener("change", () => {
    const [field, value] = filter.value ? JSON.parse(filter.value) : [];
    location.hash = listHref(state, { filter: field ? { field, value } : null, page: 1 });
  });

  const table = el("table");
  const tr = el("tr");
  for (const c of view.columns) {
    const th = el("th", { scope: "col" });
    if (c.sort) {
      const active = state.sort === c.sort;
      th.setAttribute("aria-sort", active ? (state.dir === "asc" ? "ascending" : "descending") : "none");
      const d = active && state.dir === "asc" ? "desc" : "asc";
      th.append(el("a", { href: listHref(state, { sort: c.sort, dir: d, page: 1 }), "data-sort": c.sort }, c.label));
    } else th.append(el("span", {}, c.label));
    nameNote(th.firstChild, manifest, "headers", view.scheme, c.name);
    tr.append(th);
  }
  table.append(el("thead"), el("tbody"));
  table.tHead.append(tr);
  // The code is the link (DP-016); the title is one only in a view that shows no code.
  const linksTitle = !view.columns.some((c) => c.name === "code");
  for (const r of rows) {
    const row = el("tr", { "data-code": r.code });
    for (const c of view.columns) {
      const td = el("td");
      const v = r[c.name];
      if (c.name === "code") td.classList.add("code");
      if (c.name === "code" || (c.name === "title" && linksTitle)) td.append(docLink(r.code, v));
      else if (c.name === "title") td.append(v ?? "");
      else if (c.name === "summary") td.innerHTML = v ? renderField(v, manifest.schemes) : ""; // safe HTML, as on a document's page
      else if (cellValues(view, c, v, manifest)) td.append(...linkedValues(view, c.name, cellValues(view, c, v, manifest)));
      else {
        const pills = pillNodes(view, c.name, v);
        if (pills) td.append(...pills);
        else if (v !== null && v !== undefined) {
          // The same inline markdown a document's fields get; renderField's output is safe HTML.
          const cell = el("span", typeof v === "string" && v.length > 120 ? { class: "clamp" } : {});
          cell.innerHTML = renderField(v, manifest.schemes);
          td.append(cell);
        }
        const m = meaning.get(c.name)?.get(v);
        if (m && (m.label !== m.value || m.blurb)) td.title = `${m.label}${m.blurb ? `: ${m.blurb}` : ""}`;
      }
      if (valueNotes(td, manifest, "cells", view.scheme, c.name)) td.removeAttribute("title");
      row.append(td);
    }
    table.tBodies[0].append(row);
  }

  const nav = el("nav", { id: "pages", "aria-label": "Pages" });
  if (state.page > 1) nav.append(el("a", { href: listHref(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, total ? ` Page ${state.page} of ${pages} · ${total} documents ` : " No documents "));
  if (state.page < pages) nav.append(el("a", { href: listHref(state, { page: state.page + 1 }), rel: "next" }, "Next"));

  // What the filter values mean, as luria's own index prints its status legend.
  const legend = el("details", { class: "legend" });
  legend.append(el("summary", {}, "What the values mean"));
  for (const f of view.filters.filter((x) => x.values.some((v) => v.blurb))) {
    const dl = el("dl");
    for (const v of f.values) dl.append(el("dt", {}, named(v)), el("dd", {}, v.blurb));
    legend.append(el("h3", {}, f.label), dl);
  }
  const heading = el("h1", {}, view.title);
  heading.append(" ", el("span", { class: "code" }, view.scheme));
  const label = el("label", {}, "Show ");
  label.append(filter);
  const toolbar = el("div", { class: "toolbar" });
  toolbar.append(...(view.filters.length ? [label] : []), ...(legend.childElementCount > 1 ? [legend] : []));
  const nodes = [heading, el("p", { class: "blurb" }, view.blurb), toolbar, nav, table];
  return { title: view.title, nodes };
}

// A document's body, as safe-html.js shows one: `source` where its links to files open, if not the repository.
const body = (text, doc, manifest, source = undefined) =>
  showMarkdown(el("div", { class: "body" }), text, manifest, dataURL, doc.path, source);

// A page of the docs (views.yaml `docs`): the page itself, read as documentation rather than as a
// record entry, so no facts and no relations. A link to a file the site does not publish opens where
// the repository shows it, read from the page's source (docs.source_url).
function renderDocsPage(doc, manifest) {
  const { home, sourceUrl } = manifest.docs;
  // Titled by its title alone: the code is the record's address for the page, not part of its name.
  const text = body(withoutTitle(doc.body), doc, manifest, sourceUrl ?? undefined);
  const head = el("header", { class: "doc-head" });
  if (doc.code !== home) {
    const crumbs = el("p", { class: "crumbs" });
    crumbs.append(el("a", { href: "#/docs" }, "Docs"), " / ", doc.title, ...sourceLink(doc.path, manifest));
    head.append(crumbs);
  } else head.append(...sourceLink(doc.path, manifest));
  head.append(el("h1", {}, doc.title));
  const article = el("article", { class: "docs-page" });
  article.append(text);
  return { title: doc.title, nodes: [head, article] };
}

async function renderDoc(db, { code }, manifest) {
  const [[doc], links] = await Promise.all([
    db.rows(docQuery(code, manifest)), db.rows(linksQuery(code, manifest))]);
  if (!doc) throw new Error(`no document has code \`${code}\``);
  if (partOf({ kind: "doc", code }, manifest) === "docs") return renderDocsPage(doc, manifest);
  const head = el("header", { class: "doc-head" });
  const kind = manifest.views.find((v) => v.scheme === doc.scheme);
  const line = el("p", { class: "crumbs" });
  line.append(kind ? el("a", { href: listHref({ view: kind.name, sort: "number", dir: "asc", page: 1, filter: null }) }, kind.title) : doc.scheme,
    " / ", el("span", { class: "code" }, doc.code));
  // Which fields go where is the site's views.yaml (ADR-017); how they look, its `fields`
  // (ADR-016). renderField's output is safe HTML.
  const layout = docLayout(kind, JSON.parse(doc.frontmatter), doc.scheme);
  // The scheme reads as its title, linked to its list (the code alone when it has none).
  const schemeLink = () => (kind ? el("a", { href: listHref({ view: kind.name, sort: "number", dir: "asc", page: 1, filter: null }) },
    named({ label: kind.title, value: doc.scheme })) : document.createTextNode(doc.scheme));
  for (const [k, v] of layout.header) {
    const span = el("span", { "data-field": k, title: k });
    const pills = pillNodes(kind, k, v);
    if (k === "scheme") span.append(schemeLink());
    else if (pills) span.append(...pills);
    else span.append(...plainValues(v, k, doc.scheme, manifest));
    valueNotes(span, manifest, "infobox", doc.scheme, k);
    line.append(span);
  }
  line.append(...sourceLink(doc.path, manifest));
  head.append(line);
  const fields = el("dl", { class: "facts" });
  for (const [k, v] of layout.facts) {
    const dd = el("dd");
    const pills = pillNodes(kind, k, v);
    // A field with a term index links each value to its page (ADR-019), as pills when
    // the site shows the field as pills.
    const indexed = (manifest.terms ?? []).some((t) => t.field === k) && (Array.isArray(v) || (v !== null && typeof v !== "object"));
    if (k === "scheme") dd.append(schemeLink());
    else if (pills && indexed) dd.append(...pills.map((pill) => {
      const a = el("a", { href: termHref({ field: k, value: pill.dataset.value }), "data-term": pill.dataset.value });
      a.append(pill);
      return a;
    }));
    else if (pills) dd.append(...pills);
    else if (indexed) dd.append(termLinks(k, v));
    else dd.append(...plainValues(v, k, doc.scheme, manifest));
    valueNotes(dd, manifest, "infobox", doc.scheme, k);
    const dt = el("dt");
    dt.append(el("span", {}, manifest.labels?.[doc.scheme]?.[k] ?? k.replaceAll("_", " ")));
    nameNote(dt.firstChild, manifest, "infobox", doc.scheme, k);
    fields.append(dt, dd);
  }
  // Each link under how it reads from here (core/links.js, luria ADR-174): an inbound
  // `extends` is "Extended by", beside this document's own relations. One with no
  // declared converse has no name read backwards, so it is listed as linking here.
  const { named: readings, unnamed: backrefs } = groupLinks(links);
  const sections = [];
  const rel = el("section", { "data-links": "relations" });
  rel.append(el("h2", {}, `Relations (${readings.reduce((n, g) => n + g.links.length, 0)})`));
  if (!readings.length) rel.append(el("p", { class: "none" }, "No typed relations"));
  for (const g of readings) {
    // A reading is this document's own field, or the converse its scheme declares, so its scheme describes it.
    const h3 = el("h3", { "data-reading": g.reading });
    h3.append(el("span", {}, `${g.label} (${g.links.length})`));
    nameNote(h3.firstChild, manifest, "sidebar", doc.scheme, g.reading, g.label);
    rel.append(h3);
    const ul = el("ul");
    for (const l of g.links) {
      const li = el("li");
      li.append(...codeTitle(l.other, l.other_title));
      ul.append(li);
    }
    rel.append(ul);
  }
  sections.push(rel);
  const back = el("section", { "data-links": "in" });
  back.append(el("h2", {}, `Linked from (${backrefs.length})`));
  const backList = el("ul");
  for (const l of backrefs) {
    const li = el("li");
    li.append(el("span", { class: "rel" }, l.relation), ...codeTitle(l.other, l.other_title));
    backList.append(li);
  }
  back.append(backrefs.length ? backList : el("p", { class: "none" }, "Nothing else links here"));
  sections.push(back);
  const text = body(doc.body, doc, manifest);
  // A body that opens with its own top heading titles the page with it.
  const title = text.firstElementChild?.tagName === "H1" ? text.firstElementChild : el("h1", {}, doc.title);
  const related = el("section", { class: "related" });
  if (SEARCH_INDEX) {
    const ul = el("ul");
    for (const [label, opts] of [["Similar documents", { like: doc.code }], ["Similar among its links", { like: doc.code, near: doc.code }]]) {
      const li = el("li");
      li.append(el("a", { href: searchHref(parseSearch("#/search"), opts) }, label));
      ul.append(li);
    }
    related.append(el("h2", {}, "Explore"), ul);
  }
  head.append(title);
  const article = el("article");
  article.append(head, ...definedTerms(manifest, doc.code), ...(fields.childElementCount ? [fields] : []), text);
  // Where manuscripts cite it (ADR-023). A citation shard that fails to arrive costs this
  // section, not the page: the document itself has rendered.
  const cited = await works.citedIn(doc.code).catch((error) => {
    console.warn(`where ${doc.code} is cited could not be fetched: ${error?.message ?? error}`);
    return el("p", { class: "none" }, "Where manuscripts cite it could not be fetched; reloading may help.");
  });
  const aside = el("aside");
  const drawing = documentGraph(db, doc, links, manifest);
  aside.append(...(drawing ? [drawing] : []), ...sections, ...(cited ? [cited] : []), ...(SEARCH_INDEX ? [related] : []));
  const grid = el("div", { class: "doc" });
  grid.append(article, aside);
  return { title: `${doc.code} ${doc.title}`, nodes: [grid] };
}

// The search bar (on every page) and the index's download, with a spinner.
// build.mjs says whether it shipped an index; without one the bar is hidden
// and the search route says why, rather than failing on a missing file.
const SEARCH_INDEX = typeof __SEARCH_INDEX__ === "undefined" || __SEARCH_INDEX__;
const bar = document.querySelector("#search");
// What a conversation with the record reads, or null where the site offers none (views.yaml `search.talk`).
const TALK = typeof __TALK__ === "undefined" ? null : __TALK__;
if (!SEARCH_INDEX) bar.hidden = true;
const barInput = bar.querySelector("input[name=q]");
const barEngine = bar.querySelector("select[name=engine]");
const PLACEHOLDER = { blink8m: "Search the record", bm25: "Search the record", hybrid: "Search the record" }; // the menu beside it says how
const showEngine = (engine) => { barEngine.value = engine; barInput.placeholder = PLACEHOLDER[engine]; };
const nearHere = bar.querySelector("#near-here");
const busy = document.querySelector("#busy");
const searcher = once(() => connectSearch(new URL("search/", location.href).href));
window.__mantle.search = async (options) => (await searcher()).search(options);
const index = { started: false, done: false, text: "Loading the search index, once per visit…", progress: "loading index…" };
const mb = (b) => (b / 1e6).toFixed(1);
// The indicator sits inside the search box, so showing it moves nothing.
// While the index downloads it shows the progress; a search that is still
// running after 250 ms shows a bare spinner (paging, which re-ranks kept
// scores, is done well before that).
let searchStarted = 0;
function showBusy() {
  const searching = window.__mantle.route?.kind === "search" && main.dataset.renderState === "loading";
  const downloading = index.started && !index.done && (searching || document.activeElement === barInput);
  const slow = searching && performance.now() - searchStarted >= 250;
  busy.hidden = !(downloading || slow);
  bar.classList.toggle("busy", downloading);
  busy.querySelector(".text").textContent = downloading ? index.progress : "";
  busy.title = downloading ? `${index.text}${searching ? " Your search runs when it arrives." : ""}` : "Searching…";
  busy.setAttribute("aria-label", busy.title);
}
const startIndex = once(() => {
  index.started = true;
  showBusy();
  return searcher().then((s) => s.preload((got, total) => {
    index.text = `Loading the search index: ${mb(got)} of ${mb(total)} MB, once per visit…`;
    index.progress = `index ${mb(got)} / ${mb(total)} MB`;
    showBusy();
  })).then(() => { index.done = true; showBusy(); });
});
// Downloading the index ahead of a search is a head start, not the page: if it fails, the page
// shown stays, and the next search or focus downloads it again (once forgets a failure).
const preloadIndex = () => startIndex().catch((error) => {
  index.started = false;
  showBusy();
  console.warn(`the search index did not download ahead of a search: ${error?.message ?? error}`);
});
barInput.addEventListener("focus", () => { if (barEngine.value !== "bm25") preloadIndex(); showBusy(); });
barEngine.addEventListener("change", () => {
  const here = window.__mantle.route;
  if (here?.kind === "search" && (here.state.q || here.state.near)) {
    location.hash = searchHref(here.state, { engine: barEngine.value, like: null, boost: false, page: 1 });
  } else showEngine(barEngine.value);
});
barInput.addEventListener("blur", showBusy);
bar.addEventListener("submit", (e) => {
  e.preventDefault();
  const here = window.__mantle.route;
  const base = here?.kind === "search" ? { ...here.state, like: null, near: null, page: 1 } : parseSearch("#/search");
  const near = nearHere.querySelector("input").checked ? nearHere.dataset.code : null;
  location.hash = searchHref(base, { engine: barEngine.value, q: barInput.value.trim(),
    near: near ?? (here?.kind === "search" ? here.state.near : null) });
});

const option = (value, text, selected) => {
  const o = el("option", { value }, text);
  if (selected) o.selected = true;
  return o;
};

async function renderSearch(state) {
  if (!SEARCH_INDEX) {
    return { title: "Search", nodes: [el("h1", {}, "Search"),
      el("p", {}, "This site was built without a search index, so it has no search. Browse lists every document.")] };
  }
  const keyword = state.engine === "bm25";
  const hybrid = state.engine === "hybrid" && !state.like;
  if (!keyword || state.like) preloadIndex();
  const s = await searcher();
  barInput.value = state.q;
  showEngine(state.like ? "blink8m" : state.engine);
  const go = (patch) => { location.hash = searchHref(state, { ...patch, page: 1 }); };

  const options = el("div", { class: "options" });
  options.append(...filterMenus(s.manifest.filters ?? [], state.filters, (filters) => go({ filters })));
  const lift = el("input", { type: "checkbox" });
  lift.checked = state.boost;
  lift.addEventListener("change", () => go({ boost: lift.checked }));
  const liftLabel = el("label", { title: "A document gains 0.3 × the score of its best-scoring linked document" });
  liftLabel.append(lift, " Lift by links");
  if (state.engine === "blink8m") options.append(liftLabel);
  if (state.near) {
    const hops = el("select", { "aria-label": "Links away" });
    hops.append(option("1", "1 link", state.hops === 1), option("2", "2 links", state.hops === 2));
    hops.addEventListener("change", () => go({ hops: Number(hops.value) }));
    const chip = el("span", { class: "chip" }, "Within ");
    chip.append(hops, " of ", docLink(state.near), " ");
    chip.append(el("a", { href: searchHref(state, { near: null, page: 1 }), "aria-label": "Remove" }, "×"));
    options.append(chip);
  }

  if (!state.q && !state.like) {
    const prompt = state.near ? `Type a query above to search within ${state.hops} link${state.hops > 1 ? "s" : ""} of ${state.near}.`
      : keyword ? "Type a query above: BM25 ranks the documents that contain its words (stemmed, so attach finds attached)."
        : state.engine === "hybrid" ? "Type a query above: documents are ranked by meaning (Blink8M) and by keyword (BM25), and the two rankings merged."
        : "Type a query above: Blink8M matches it by meaning against every section of the record.";
    return { title: "Search", nodes: [el("h1", {}, "Search"), options, el("p", {}, prompt)] };
  }
  const r = await s.search(searchOptions(state));
  const heading = el("h1", {}, state.like ? "Similar to " : `Results for “${state.q}”`);
  if (state.like) heading.append(...codeTitle(state.like, await s.title(state.like)));
  const list = el("ol", { class: "results", start: String((state.page - 1) * 10 + 1) });
  for (const [code, title, score] of r.results) {
    const li = el("li");
    const link = docLink(code);
    link.classList.add("code");
    li.append(link, el("span", { class: "doc-title" }, title), " ", el("span", { class: "score", title: hybrid ? "sum of inverse ranks in the two searches" : "similarity score" }, score.toFixed(hybrid ? 4 : 3)), " ",
      el("a", { class: "more", href: searchHref(parseSearch("#/search"), { like: code }) }, "similar"));
    list.append(li);
  }
  const nav = el("nav", { class: "pages", "aria-label": "Pages" });
  if (state.page > 1) nav.append(el("a", { href: searchHref(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, r.total ? ` Page ${state.page} of ${r.pages} · ${r.total} documents ` : " No documents "));
  if (state.page < r.pages) nav.append(el("a", { href: searchHref(state, { page: state.page + 1 }), rel: "next" }, "Next"));
  const whyText = emptyReason(state, r);
  const why = whyText ? [el("p", {}, whyText)] : [];
  const talk = TALK && state.q ? [el("p", {}, "")] : [];
  talk[0]?.append(el("a", { href: talkHref(state.q) }, "Ask the record this"), ", for an answer written from its documents");
  const cost = el("p", { class: "cost" }, `${r.ms.toFixed(0)} ms; ${(r.bytes / 1e3).toFixed(1)} KB fetched for this page`);
  window.__mantle.last = { ms: r.ms, bytes: r.bytes, requests: r.requests, stages: r.stages };
  return { title: `${state.like ?? state.q} · ${state.like ? "Blink8M" : ENGINES[state.engine]}`, nodes: [heading, options, ...talk, nav, ...why, list, nav.cloneNode(true), cost] };
}

// The manifest is all the list of views needs; DuckDB starts the first
// time a list or a document is shown.
const manifestOf = once(() => fetch(new URL("manifest.json", dataURL)).then((r) => {
  if (!r.ok) throw new Error(`manifest.json: HTTP ${r.status}`);
  return r.json();
}));
const engine = once(async () => {
  const [db, manifest] = await Promise.all([connect(dataURL), manifestOf()]);
  mark("engine");
  return { db, manifest };
});

// A conversation calls the record's tools as an agent does (page-record.js), over this page's search and engine.
const talkPage = async () => {
  if (!TALK) throw new Error("this site can't be talked to: its views.yaml has no `search.talk`");
  startIndex().catch((error) => console.warn(`the search index did not download ahead of a message: ${error?.message ?? error}`));
  return renderTalk({ record: record(), embed: async () => (await searcher()).embed, fields: TALK.fields,
    title: siteTitle(await manifestOf()), ask: new URLSearchParams(location.hash.split("?")[1] ?? "").get("q") ?? "" });
};
let opened = null;
const record = () => (opened ??= pageRecord({ searcher, engine, manifest: manifestOf }));

let generation = 0;
async function render() {
  const mine = ++generation;
  const started = performance.now();
  main.dataset.renderState = "loading";
  delete main.dataset.reason;
  delete main.dataset.hovers;
  const status = document.querySelector("#status");
  status.removeAttribute("role");
  let page;
  if (/^#\/search(\?|$)/.test(location.hash)) {
    const state = parseSearch(location.hash);
    window.__mantle.route = { kind: "search", state };
    status.textContent = "";
    searchStarted = performance.now();
    showBusy();
    setTimeout(showBusy, 260);
    page = await renderSearch(state);
  } else if (/^#\/talk(\?|$)/.test(location.hash)) {
    window.__mantle.route = { kind: "talk" };
    page = await talkPage();
  } else {
    const manifest = await manifestOf();
    const route = parseRoute(location.hash, manifest);
    window.__mantle.route = route;
    if (route.kind === "home") page = await renderHome(route, manifest);
    else if (route.kind === "views") {
      page = renderViews(manifest);
      page.nodes.push(...await works.browse());
    } else if (route.kind === "terms") page = renderTermIndex(route, manifest);
    else if (route.kind === "page") page = await renderPage(route, manifest);
    else if (route.kind === "manuscript") page = await works.render(route, manifest);
    else {
      status.textContent = timings.engine ? "" : "Loading the query engine…";
      const { db } = await engine();
      page = route.kind === "doc" ? await renderDoc(db, route, manifest)
        : route.kind === "graph" ? await renderGraph(db, route, manifest)
          : route.kind === "term" ? await renderTerm(db, route, manifest, dataURL) : await renderList(db, route, manifest);
    }
    if (["doc", "term", "page", "manuscript"].includes(route.kind)) page.nodes.unshift(...await hubStrip(route, manifest));
  }
  const site = await manifestOf().catch(() => null); // a search page renders without it
  if (mine !== generation) { page.leave?.(); return; } // a later route took over
  const route = window.__mantle.route;
  nearHere.hidden = route.kind !== "doc";
  if (route.kind === "doc") {
    nearHere.dataset.code = route.code;
    nearHere.querySelector("span").textContent = route.code;
  } else nearHere.querySelector("input").checked = false;
  // Which part the reader is in, where the site keeps its docs apart from its record (views.yaml `docs`).
  const part = site ? partOf(route, site) : null;
  const docsLink = document.querySelector("#bar nav a[data-part=docs]");
  const recordLink = document.querySelector("#bar nav a[data-part=record]");
  for (const a of [docsLink, recordLink, document.querySelector("#bar nav a[data-part=talk]")]) {
    if (a.dataset.part === part) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  main.dataset.part = part ?? "";
  // The front page has no side panel, so its column is centred in the page rather than held to the left.
  if (route.kind !== "search" && atFront(location.hash)) main.dataset.front = ""; else delete main.dataset.front;
  // The front page is titled by the site alone, whatever it opens on: "Nucleation", not "Nucleation · Nucleation".
  document.title = pageTitle(route.kind !== "search" && atFront(location.hash) ? "" : page.title, site);
  leaving?.();
  leaving = page.leave ?? null;
  content.replaceChildren(...page.nodes);
  restoreFilter();
  hovers(site, mine).catch((error) => console.warn(`hover text not loaded: ${error?.message ?? error}`));
  status.textContent = "";
  window.__mantle.lastRenderMs = Math.round(performance.now() - started);
  mark("firstRender");
  main.dataset.renderState = "rendered";
  showBusy();
  scrollTo(0, 0);
}

// The hover text of links to documents (views.yaml `hover`; link-hover.js). That of the page's own is read
// in one query after the page is shown, so it never holds the page up. A site without `hover` reads nothing.
const links = once(() => linkHovers(async (query) => (await engine()).db.rows(query)));
async function hovers(site, mine) {
  if (!site?.hover) return;
  const n = await (await links()).load(content);
  if (mine === generation) main.dataset.hovers = String(n);
}

// A route's failure is shown only while it is still the route: one the reader has already left
// (they clicked on before it finished) would otherwise empty the page they went to.
function route() {
  const mine = generation + 1; // render() takes this number first thing
  render().catch((error) => { if (mine === generation) fail(error); else console.warn(`a page left before it finished failed: ${error?.message ?? error}`); });
}
window.addEventListener("hashchange", route);
route();
