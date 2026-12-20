// experiments/duckdb-views/src/main.js
// The page: render the route in the hash, which is a page of the
// literature list, one document with its links both ways, or a semantic
// search (#/search…). Lists and documents are queries over the record's
// Parquet files, run by DuckDB, which starts the first time one is shown.
// Search is static-search's: an int8 index downloaded once per visit
// (started when the search bar is focused or a search is shown) and scored
// in plain JS. Nothing is rendered ahead of time. Readiness is declared on
// <main data-render-state>, and every failure is written into the page.
import { connect } from "./engine.js";
import { connect as connectSearch } from "../../static-search/web/src/search.js";
import { renderField, renderMarkdown } from "./core/markdown.js";
import { ENGINES, parseSearch, searchHref, searchOptions } from "./core/search-route.js";
import { LITERATURE, docQuery, linksQuery, listQuery, parseRoute } from "./core/view.js";

const view = LITERATURE;
const main = document.querySelector("main");
const content = document.querySelector("#content");
const timings = {};
window.__mantle = { view: view.name, timings, route: null };
const once = (f) => { let p; return () => (p ??= f()); };
const mark = (name) => { timings[name] ??= Math.round(performance.now()); };

function fail(why) {
  main.dataset.renderState = "error";
  main.dataset.reason = String(why?.message ?? why);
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

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
const docLink = (code, text) => el("a", { href: `#/doc/${encodeURIComponent(code)}`, "data-doc": code }, text ?? code);

function listHref(state, patch) {
  const next = { ...state, ...patch };
  const q = new URLSearchParams({ sort: next.sort, dir: next.dir, page: String(next.page) });
  if (next.status) q.set("status", next.status);
  return `#/literature?${q}`;
}

async function renderList(db, state, manifest) {
  const counts = manifest.statuses;
  const query = listQuery(view, state, manifest);
  const { total, pages } = query;
  const rows = total ? await db.rows(query) : [];

  const filter = el("select", { id: "filter", "aria-label": "Status" });
  filter.append(el("option", { value: "" }, `All statuses (${counts.reduce((a, c) => a + c.n, 0)})`));
  for (const c of counts) {
    const opt = el("option", { value: c.status }, `${c.status} (${c.n})`);
    if (c.status === state.status) opt.selected = true;
    filter.append(opt);
  }
  filter.addEventListener("change", () => { location.hash = listHref(state, { status: filter.value, page: 1 }); });

  const table = el("table");
  const tr = el("tr");
  for (const c of view.columns) {
    const th = el("th", { scope: "col" });
    if (c.sortable) {
      const active = state.sort === c.name;
      th.setAttribute("aria-sort", active ? (state.dir === "asc" ? "ascending" : "descending") : "none");
      const d = active && state.dir === "asc" ? "desc" : "asc";
      th.append(el("a", { href: listHref(state, { sort: c.name, dir: d, page: 1 }), "data-sort": c.name }, c.label));
    } else th.textContent = c.label;
    tr.append(th);
  }
  table.append(el("thead"), el("tbody"));
  table.tHead.append(tr);
  for (const r of rows) {
    const row = el("tr", { "data-code": r.code });
    for (const c of view.columns) {
      const td = el("td");
      if (c.name === "code" || c.name === "title") td.append(docLink(r.code, r[c.name]));
      else td.textContent = r[c.name] ?? "";
      row.append(td);
    }
    table.tBodies[0].append(row);
  }

  const nav = el("nav", { id: "pages", "aria-label": "Pages" });
  if (state.page > 1) nav.append(el("a", { href: listHref(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, ` Page ${state.page} of ${pages} · ${total} works `));
  if (state.page < pages) nav.append(el("a", { href: listHref(state, { page: state.page + 1 }), rel: "next" }, "Next"));

  const label = el("label", {}, "Status ");
  label.append(filter);
  return { title: `${view.title} · mantle spike`, nodes: [el("h1", {}, view.title), label, nav, table] };
}

// The body as HTML. renderMarkdown escapes raw HTML and refuses unsafe
// links, so its output is safe to set as innerHTML.
function body(text, schemes) {
  const div = el("div", { class: "body" });
  div.innerHTML = renderMarkdown(text, schemes);
  return div;
}

async function renderDoc(db, { code }, manifest) {
  const [[doc], links] = await Promise.all([
    db.rows(docQuery(view, code, manifest)), db.rows(linksQuery(view, code, manifest))]);
  if (!doc) throw new Error(`no document has code \`${code}\``);
  const head = el("header");
  head.append(el("p", {}, `${doc.code} · ${doc.scheme} · ${doc.status}${doc.date ? ` · ${doc.date}` : ""}`));
  // The header already says these; renderField's output is safe HTML.
  const shown = new Set(["title", "number", "status", "date", "version"]);
  const fields = el("dl");
  for (const [k, v] of Object.entries(JSON.parse(doc.frontmatter))) {
    if (shown.has(k)) continue;
    const dd = el("dd");
    dd.innerHTML = renderField(v, manifest.schemes);
    fields.append(el("dt", {}, k), dd);
  }
  const sections = [];
  for (const [d, heading] of [["out", "Links"], ["in", "Linked from"]]) {
    const mine = links.filter((l) => l.dir === d);
    const sec = el("section", { "data-links": d });
    sec.append(el("h2", {}, `${heading} (${mine.length})`));
    const ul = el("ul");
    for (const l of mine) {
      const li = el("li", {}, `${l.relation}: `);
      li.append(docLink(l.other, l.other_title ? `${l.other} ${l.other_title}` : l.other));
      ul.append(li);
    }
    sec.append(ul);
    sections.push(sec);
  }
  const text = body(doc.body, manifest.schemes);
  // A body that opens with its own top heading titles the page with it.
  const title = text.firstElementChild?.tagName === "H1" ? text.firstElementChild : el("h1", {}, doc.title);
  const related = el("p", { class: "related" });
  related.append(el("a", { href: searchHref(parseSearch("#/search"), { like: doc.code }) }, "Similar documents"), " · ",
    el("a", { href: searchHref(parseSearch("#/search"), { like: doc.code, near: doc.code }) }, "Similar among its links"));
  return { title: `${doc.code} ${doc.title} · mantle spike`, nodes: [head, title, related, fields, text, ...sections] };
}

// The search bar (on every page) and the index's download, with a spinner.
const bar = document.querySelector("#search");
const barInput = bar.querySelector("input[name=q]");
const barEngine = bar.querySelector("select[name=engine]");
const PLACEHOLDER = { blink8m: "Search by meaning", bm25: "Search by keyword" };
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
barInput.addEventListener("focus", () => { if (barEngine.value === "blink8m") startIndex().catch(fail); showBusy(); });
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
  const keyword = state.engine === "bm25";
  if (!keyword || state.like) startIndex().catch(fail);
  const s = await searcher();
  barInput.value = state.q;
  showEngine(state.like ? "blink8m" : state.engine);
  const go = (patch) => { location.hash = searchHref(state, { ...patch, page: 1 }); };

  const options = el("div", { class: "options" });
  const kinds = el("select", { "aria-label": "Kind" });
  const counts = await s.schemes();
  kinds.append(option("", `All kinds (${counts.reduce((a, c) => a + c.n, 0)})`, !state.scheme));
  for (const c of counts) kinds.append(option(c.scheme, `${c.scheme} (${c.n})`, c.scheme === state.scheme));
  kinds.addEventListener("change", () => go({ scheme: kinds.value || null }));
  const lift = el("input", { type: "checkbox" });
  lift.checked = state.boost;
  lift.addEventListener("change", () => go({ boost: lift.checked }));
  const liftLabel = el("label", { title: "A document gains 0.3 × the score of its best-scoring linked document" });
  liftLabel.append(lift, " Lift by links");
  options.append(kinds);
  if (!keyword) options.append(liftLabel);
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
        : "Type a query above: Blink8M matches it by meaning against every section of the record.";
    return { title: "Search · mantle spike", nodes: [el("h1", {}, "Search"), options, el("p", {}, prompt)] };
  }
  const r = await s.search(searchOptions(state));
  const heading = el("h1", {}, state.like ? "Similar to " : `Results for “${state.q}”`);
  if (state.like) heading.append(docLink(state.like, `${state.like} ${await s.title(state.like)}`));
  const list = el("ol", { class: "results", start: String((state.page - 1) * 10 + 1) });
  for (const [code, title, score] of r.results) {
    const li = el("li");
    li.append(docLink(code, `${code} ${title}`), " ", el("span", { class: "score" }, score.toFixed(3)), " ",
      el("a", { class: "more", href: searchHref(parseSearch("#/search"), { like: code }) }, "similar"));
    list.append(li);
  }
  const nav = el("nav", { class: "pages", "aria-label": "Pages" });
  if (state.page > 1) nav.append(el("a", { href: searchHref(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, r.total ? ` Page ${state.page} of ${r.pages} · ${r.total} documents ` : " No documents "));
  if (state.page < r.pages) nav.append(el("a", { href: searchHref(state, { page: state.page + 1 }), rel: "next" }, "Next"));
  let whyText = "";
  if (!r.total && !state.like && keyword) {
    whyText = r.ids.length ? `No document contains ${r.ids.length > 1 ? "any of " : ""}${r.ids.join(", ")} (the query's terms, stemmed).`
      : "The query has no words of two or more letters or digits.";
  } else if (!r.total && !state.like && !r.ids.length) whyText = "None of the query's words are in the model's vocabulary.";
  const why = whyText ? [el("p", {}, whyText)] : [];
  const cost = el("p", { class: "cost" }, `${r.ms.toFixed(0)} ms; ${(r.bytes / 1e3).toFixed(1)} KB fetched for this page`);
  window.__mantle.last = { ms: r.ms, bytes: r.bytes, requests: r.requests, stages: r.stages };
  return { title: `${state.like ?? state.q} · ${state.like ? "Blink8M" : ENGINES[state.engine]} · mantle spike`, nodes: [heading, options, nav, ...why, list, nav.cloneNode(true), cost] };
}

// DuckDB starts the first time a list or a document is shown.
const engine = once(async () => {
  const manifestReady = fetch(new URL("manifest.json", dataURL)).then((r) => {
    if (!r.ok) throw new Error(`manifest.json: HTTP ${r.status}`);
    return r.json();
  });
  const [db, manifest] = await Promise.all([connect(dataURL), manifestReady]);
  mark("engine");
  return { db, manifest };
});

let generation = 0;
async function render() {
  const mine = ++generation;
  const started = performance.now();
  main.dataset.renderState = "loading";
  delete main.dataset.reason;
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
  } else {
    const route = parseRoute(location.hash, view);
    window.__mantle.route = route;
    status.textContent = timings.engine ? "" : "Loading the query engine…";
    const { db, manifest } = await engine();
    page = route.kind === "doc" ? await renderDoc(db, route, manifest) : await renderList(db, route, manifest);
  }
  if (mine !== generation) return; // a later route took over
  const route = window.__mantle.route;
  nearHere.hidden = route.kind !== "doc";
  if (route.kind === "doc") {
    nearHere.dataset.code = route.code;
    nearHere.querySelector("span").textContent = route.code;
  } else nearHere.querySelector("input").checked = false;
  document.title = page.title;
  content.replaceChildren(...page.nodes);
  status.textContent = "";
  window.__mantle.lastRenderMs = Math.round(performance.now() - started);
  mark("firstRender");
  main.dataset.renderState = "rendered";
  showBusy();
  scrollTo(0, 0);
}

window.addEventListener("hashchange", () => render().catch(fail));
render().catch(fail);
