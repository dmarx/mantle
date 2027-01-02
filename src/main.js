// src/main.js
// The page: render the route in the hash, which is the front page, the list of views, a
// page of one view (a scheme's documents, as views.yaml declares), a term
// index or one of its terms, one
// document with its links both ways, or a search (#/search…). Lists and documents are queries over the record's
// Parquet files, run by DuckDB, which starts the first time one is shown;
// the list of views needs only the manifest.
// Search (search.js): an int8 index downloaded once per visit
// (started when the search bar is focused or a search is shown) and scored
// in plain JS. Nothing is rendered ahead of time. Readiness is declared on
// <main data-render-state>, and every failure is written into the page.
import { connect } from "./engine.js";
import { connect as connectSearch } from "./search.js";
import { ENGINES, parseSearch, searchOptions } from "./core/search-route.js";
import { el, sourceLink } from "./dom.js";
import { browseOf } from "./core/browse.js";
import { documentPage } from "./document-page.js";
import { followAnchors, shower, showMarkdown } from "./safe-html.js";
import { headerState } from "./header.js";
import { pageRecord } from "./page-record.js";
import { conversation } from "./talk/conversation.js";
import { once } from "./core/once.js";
import { loadAgain, redeployed, settled } from "./redeployed.js";
import { besideCited } from "./document-graph.js";
import { linkHovers } from "./link-hover.js";
import { manuscripts } from "./manuscripts-page.js";
import { hubCode, hubLinks } from "./core/hub.js";
import { atFront, pageTitle, parseRoute, partOf, siteTitle, sourceOf } from "./core/view.js";
import { graphPage } from "./graph-page.js";
import { listPage, termPage, termsPage } from "./list-page.js";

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
// A browser says so, as an error, when a ResizeObserver's answer waits for the next frame. Nothing failed: a template's
// component that fits itself to its text sets it off.
const waiting = (e) => !e.error && /^ResizeObserver loop/.test(e.message);
window.addEventListener("error", (e) => { if (!waiting(e)) fail(e.error ?? e.message); });
window.addEventListener("unhandledrejection", (e) => fail(e.reason));

// `?data=data10` reads another data directory (the scale test's copies).
const dir = new URLSearchParams(location.search).get("data") ?? "data";
if (!/^data\w*$/.test(dir)) throw new Error(`data directory \`${dir}\` is not one this page reads`);
const dataURL = new URL(`${dir}/`, location.href);
const templates = once(() => import(new URL(__TEMPLATES__, location.href).href)); // template-page.jsx, a file of its own, with React
// The pages every site has that are templates, each opened once and shown as often as it is asked for.
const sitePage = Object.fromEntries(["search", "browse", "list", "terms", "term", "document", "docs", "graph", "manuscript", "chapter", "home", "talk"].map((name) => [name, once(async () => {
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
async function homePage({ path }, manifest) {
  const r = await fetch(new URL(`home/${path.split("/").map(encodeURIComponent).join("/")}`, dataURL));
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const text = await r.text();
  return { title: "", source: sourceOf(path, manifest), draw: { body: (node) => showMarkdown(node, text, manifest, dataURL, path) } };
}

/** The page every site has called `name`, showing what `given` resolves to; `titled` names it in the tab. */
async function shown(name, given, titled = (g) => g.title) {
  const [page, props] = await Promise.all([sitePage[name](), given]);
  return { title: titled(props), nodes: [page.node], leave: page.leave, show: () => page.show(props) };
}

// A document, or a page of the docs (views.yaml `docs`), which reads as documentation rather than as a record entry.
function renderDoc(db, { code }, manifest) {
  const part = partOf({ kind: "doc", code }, manifest) === "docs" ? "docs" : "document";
  return shown(part, documentPage({ db, code, manifest, works, dataURL, part, search: SEARCH_INDEX }), (g) => (part === "docs" ? g.title : `${g.code} ${g.title}`));
}

// build.mjs says whether it shipped a search index; without one the header has no box,
// and the search route says why, rather than failing on a missing file.
const SEARCH_INDEX = typeof __SEARCH_INDEX__ === "undefined" || __SEARCH_INDEX__;
// What a conversation with the record reads, or null where the site offers none (views.yaml `search.talk`).
const TALK = typeof __TALK__ === "undefined" ? null : __TALK__;
const searcher = once(() => connectSearch(new URL("search/", location.href).href));
window.__mantle.search = async (options) => (await searcher()).search(options);

// The header is there from the first paint, written by the build; React takes it over when it arrives.
// A search asked for before then waits for it.
const bar = document.querySelector("#bar");
const header = headerState({ searcher, route: () => window.__mantle.route,
  soon: () => sitePage.search().catch((error) => console.warn(`the search page did not download ahead of a search: ${error?.message ?? error}`)) });
let pressed = false;
const press = (e) => { e.preventDefault(); pressed = true; };
bar.addEventListener("submit", press);
templates().then((t) => t.header(bar, { site: JSON.parse(document.querySelector("#site").textContent), store: header, pressed: () => pressed }))
  .then(() => bar.removeEventListener("submit", press))
  .catch((error) => console.warn(`the header's links work, and its search does not: ${error?.message ?? error}`));

async function renderSearch(state) {
  if (!SEARCH_INDEX) {
    return { title: "Search", nodes: [el("h1", {}, "Search"),
      el("p", {}, "This site was built without a search index, so it has no search. Browse lists every document.")] };
  }
  if (state.engine !== "bm25" || state.like) header.preload();
  const [s, page] = await Promise.all([searcher(), sitePage.search()]);
  header.change({ q: state.q, engine: state.like ? "blink8m" : state.engine });
  const answer = state.q || state.like ? await s.search(searchOptions(state)) : null;
  const likeTitle = state.like ? await s.title(state.like) : null;
  if (answer) window.__mantle.last = { ms: answer.ms, bytes: answer.bytes, requests: answer.requests, stages: answer.stages };
  return { title: answer ? `${state.like ?? state.q} · ${state.like ? "Blink8M" : ENGINES[state.engine]}` : "Search",
    nodes: [page.node], leave: page.leave,
    show: () => page.show({ state, filters: s.manifest.filters ?? [], answer, likeTitle, talk: Boolean(TALK) }) };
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
  header.preload("a message");
  talking ??= conversation({ record: record(), embed: async () => (await searcher()).embed, fields: TALK.fields });
  talking.open();
  return shown("talk", { conversation: talking, title: siteTitle(await manifestOf()), ask: new URLSearchParams(location.hash.split("?")[1] ?? "").get("q") ?? "" }, () => "Talk");
};
let talking = null; // kept while the site is open, so a reader who follows a citation comes back to it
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
    header.searching(true);
    page = await renderSearch(state);
  } else if (/^#\/talk(\?|$)/.test(location.hash)) {
    window.__mantle.route = { kind: "talk" };
    page = await talkPage();
  } else {
    const manifest = await manifestOf();
    const route = parseRoute(location.hash, manifest);
    window.__mantle.route = route;
    if (route.kind === "home") page = await shown("home", homePage(route, manifest));
    else if (route.kind === "views") page = await shown("browse", works.index().then((ix) => browseOf(manifest, ix.works)), () => "Browse");
    else if (route.kind === "terms") page = await shown("terms", termsPage(route, manifest));
    else if (route.kind === "page") page = await renderPage(route, manifest);
    else if (route.kind === "manuscript") {
      const { template, given, title } = await works.pageOf(route, manifest);
      page = await shown(template, given, () => title);
    }
    else {
      status.textContent = timings.engine ? "" : "Loading the query engine…";
      const { db } = await engine();
      page = route.kind === "doc" ? await renderDoc(db, route, manifest)
        : route.kind === "graph" ? await shown("graph", graphPage(db, route, manifest))
          : route.kind === "term" ? await shown("term", termPage(db, route, manifest, dataURL), ({ term }) => `${term.label} · ${term.index.title}`)
            : await shown("list", listPage(db, route, manifest));
    }
    if (["doc", "term", "page", "manuscript"].includes(route.kind)) page.nodes.unshift(...await hubStrip(route, manifest));
  }
  const site = await manifestOf().catch(() => null); // a search page renders without it
  if (mine !== generation) { // a later route took over, and the page it shows may be this same one
    if (page.leave !== leaving) page.leave?.();
    return;
  }
  const route = window.__mantle.route;
  // Which part the reader is in, where the site keeps its docs apart from its record (views.yaml `docs`).
  const part = site ? partOf(route, site) : null;
  header.at(part, route);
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
  settled();
  header.searching(false);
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
// (they clicked on before it finished) would otherwise empty the page they went to. Where the site was published
// again since this page loaded, its files have gone, so the page is loaded again in its place, once (redeployed.js),
// unless that would lose a conversation: then it is for the reader to do.
function route() {
  const mine = generation + 1; // render() takes this number first thing
  render().catch(async (error) => {
    if (mine === generation) header.searching(false); // it says so only while a search is being run
    const replaced = mine === generation && await redeployed();
    if (mine !== generation) console.warn(`a page left before it finished failed: ${error?.message ?? error}`);
    else if (replaced && talking?.get().turns.length) fail("the site has been updated since you opened it. Reloading shows the page and ends your conversation; go back to keep it.");
    else if (!replaced || !loadAgain()) fail(error);
  });
}
window.addEventListener("hashchange", route);
route();
