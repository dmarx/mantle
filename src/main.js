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
import { ENGINES, parseSearch, searchHref, searchOptions } from "./core/search-route.js";
import { chainMarkdown, outlineMarkdown } from "./core/graph-layout.js";
import { plainRow } from "./core/plain.js";
import { codeTitle, docLink, el, named, sourceLink } from "./dom.js";
import { browseOf } from "./core/browse.js";
import { documentPage } from "./document-page.js";
import { linkedValues, pillNodes } from "./field-values.js";
import { followAnchors, shower, showMarkdown } from "./safe-html.js";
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
const templates = once(() => import(new URL(__TEMPLATES__, location.href).href)); // template-page.jsx, a file of its own, with React
// The pages every site has that are templates, each opened once and shown as often as it is asked for.
const sitePage = Object.fromEntries(["search", "browse", "document", "docs"].map((name) => [name, once(async () => {
  const [{ open }, manifest] = await Promise.all([templates(), manifestOf()]);
  const base = new URL("images/", dataURL);
  return open(name, { base, show: shower(manifest.templates?.[name] ?? "", manifest, base) });
})]));
let leaving = null; // takes down what the page shown is running, where it is one of those
const works = manuscripts(dataURL, () => engine());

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
    // A template (ADR-tmpy9oim): React, over the rows and passages the build found it reads.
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

// A document, or a page of the docs (views.yaml `docs`), which reads as documentation rather than as a record entry.
async function renderDoc(db, { code }, manifest) {
  const part = partOf({ kind: "doc", code }, manifest) === "docs" ? "docs" : "document";
  const [page, given] = await Promise.all([sitePage[part](), documentPage({ db, code, manifest, works, dataURL, part, search: SEARCH_INDEX })]);
  return { title: part === "docs" ? given.title : `${given.code} ${given.title}`, nodes: [page.node], leave: page.leave, show: () => page.show(given) };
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
barInput.addEventListener("focus", () => {
  sitePage.search().catch((error) => console.warn(`the search page did not download ahead of a search: ${error?.message ?? error}`));
  if (barEngine.value !== "bm25") preloadIndex();
  showBusy();
});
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

async function renderSearch(state) {
  if (!SEARCH_INDEX) {
    return { title: "Search", nodes: [el("h1", {}, "Search"),
      el("p", {}, "This site was built without a search index, so it has no search. Browse lists every document.")] };
  }
  if (state.engine !== "bm25" || state.like) preloadIndex();
  const [s, page] = await Promise.all([searcher(), sitePage.search()]);
  barInput.value = state.q;
  showEngine(state.like ? "blink8m" : state.engine);
  const answer = state.q || state.like ? await s.search(searchOptions(state)) : null;
  const title = state.like ? await s.title(state.like) : null;
  if (answer) window.__mantle.last = { ms: answer.ms, bytes: answer.bytes, requests: answer.requests, stages: answer.stages };
  return { title: answer ? `${state.like ?? state.q} · ${state.like ? "Blink8M" : ENGINES[state.engine]}` : "Search",
    nodes: [page.node], leave: page.leave,
    show: () => page.show({ state, filters: s.manifest.filters ?? [], answer, title, talk: Boolean(TALK) }) };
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
      const [browse, { works: written }] = await Promise.all([sitePage.browse(), works.index()]);
      page = { title: "Browse", nodes: [browse.node], leave: browse.leave, show: () => browse.show(browseOf(manifest, written)) };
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
  if (mine !== generation) { // a later route took over, and the page it shows may be this same one
    if (page.leave !== leaving) page.leave?.();
    return;
  }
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
  if (page.leave !== leaving) leaving?.();
  leaving = page.leave ?? null;
  page.show?.();
  // A search after a search is the same page: moving it would close its menus and lose the reader's place in them.
  if (page.nodes.some((n, i) => n !== content.childNodes[i]) || page.nodes.length !== content.childNodes.length) content.replaceChildren(...page.nodes);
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
