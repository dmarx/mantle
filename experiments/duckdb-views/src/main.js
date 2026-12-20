// experiments/duckdb-views/src/main.js
// The page: read the view's manifest, then render one page of rows per hash
// state from the precomputed page files the build wrote, with no query
// engine. A title search is the one state no file answers; only then is the
// engine module imported. Readiness is declared on <main data-render-state>,
// and every failure is written into the page.
import { LITERATURE, needsEngine, parseState } from "./core/view.js";
import { assemble, filterSlug, pagePlan, pick, rowsPlan } from "./core/precomputed.js";

const view = LITERATURE;
const main = document.querySelector("main");
const timings = {};
window.__mantle = { view: view.name, timings, state: null, engine: false };

const mark = (name) => {
  timings[name] = Math.round(performance.now());
};

function fail(why) {
  main.dataset.renderState = "error";
  main.dataset.reason = String(why?.message ?? why);
  // Rows from the state before are not the answer to this one.
  document.querySelector("table").replaceChildren();
  document.querySelector("#pages").replaceChildren();
  const box = document.querySelector("#status");
  box.setAttribute("role", "alert");
  box.textContent = `This view could not be shown: ${main.dataset.reason}`;
}
window.addEventListener("error", (e) => fail(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => fail(e.reason));

// `?data=data10` reads another data directory (the scale test's copies).
const dir = new URLSearchParams(location.search).get("data") ?? "data";
if (!/^data\w*$/.test(dir)) throw new Error(`data directory \`${dir}\` is not one this page reads`);
const dataURL = new URL(`${dir}/`, location.href);

async function json(path) {
  const res = await fetch(new URL(path, dataURL));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function href(state, patch) {
  const next = { ...state, ...patch };
  const q = new URLSearchParams({ sort: next.sort, dir: next.dir, page: String(next.page) });
  if (next.status) q.set("status", next.status);
  if (next.q) q.set("q", next.q);
  return `#?${q}`;
}

function header(state) {
  const tr = el("tr");
  for (const c of view.columns) {
    const th = el("th", { scope: "col" });
    if (c.sortable) {
      const active = state.sort === c.name;
      th.setAttribute("aria-sort", active ? (state.dir === "asc" ? "ascending" : "descending") : "none");
      const dir = active && state.dir === "asc" ? "desc" : "asc";
      th.append(el("a", { href: href(state, { sort: c.name, dir, page: 1 }), "data-sort": c.name }, c.label));
    } else {
      th.textContent = c.label;
    }
    tr.append(th);
  }
  return tr;
}

function body(list) {
  const frag = document.createDocumentFragment();
  for (const r of list) {
    const tr = el("tr", { "data-code": r.code });
    for (const c of view.columns) tr.append(el("td", {}, r[c.name] ?? ""));
    frag.append(tr);
  }
  return frag;
}

// A stored page is rows of values in the manifest's column order.
const objects = (manifest, list) =>
  list.map((values) => Object.fromEntries(manifest.columns.map((c, i) => [c, values[i]])));

async function fromPages(manifest, state) {
  const plan = pagePlan(manifest, state);
  const stored = await Promise.all(plan.files.map(json));
  return { rows: objects(manifest, assemble(plan, stored)), total: plan.total };
}

// The engine finds which rows match; the key-order pages hold the rows.
async function fromEngine(manifest, state) {
  window.__mantle.engine = true;
  const { search } = await import("./search.js");
  const { ordinals, total } = await search(view, state, dataURL, mark);
  const plan = rowsPlan(manifest, ordinals);
  const stored = await Promise.all(plan.files.map(json));
  return { rows: objects(manifest, pick(plan, stored)), total };
}

async function render(manifest) {
  const started = performance.now();
  main.dataset.renderState = "loading";
  const state = parseState(location.hash, view);
  window.__mantle.state = state;
  const status = document.querySelector("#status");
  if (needsEngine(state)) status.textContent = "Loading search…";
  const { rows, total } = needsEngine(state) ? await fromEngine(manifest, state) : await fromPages(manifest, state);
  const pages = Math.max(1, Math.ceil(total / view.pageSize));
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);
  status.textContent = "";

  const table = document.querySelector("table");
  table.replaceChildren(el("thead"), el("tbody"));
  table.tHead.append(header(state));
  table.tBodies[0].append(body(rows));

  const filter = document.querySelector("#filter");
  filter.replaceChildren();
  for (const [slug, f] of Object.entries(manifest.filters)) {
    const opt = el("option", { value: f.status }, `${f.label} (${f.count})`);
    if (slug === filterSlug(state.status)) opt.selected = true;
    filter.append(opt);
  }
  document.querySelector("#q").value = state.q;

  const nav = document.querySelector("#pages");
  nav.replaceChildren();
  if (state.page > 1) nav.append(el("a", { href: href(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  const what = state.q ? `works with “${state.q}” in the title` : "works";
  nav.append(el("span", { role: "status" }, ` Page ${state.page} of ${pages} · ${total} ${what} `));
  if (state.page < pages) nav.append(el("a", { href: href(state, { page: state.page + 1 }), rel: "next" }, "Next"));

  window.__mantle.lastRenderMs = Math.round(performance.now() - started);
  if (!timings.firstRows) mark("firstRows");
  main.dataset.renderState = "rendered";
}

async function start() {
  const manifest = await json("manifest.json");
  mark("manifest");
  const current = () => parseState(location.hash, view);
  document.querySelector("#filter").addEventListener("change", (e) => {
    location.hash = href(current(), { status: e.target.value, page: 1 });
  });
  document.querySelector("#search").addEventListener("submit", (e) => {
    e.preventDefault();
    location.hash = href(current(), { q: e.target.elements.q.value.trim(), page: 1 });
  });
  window.addEventListener("hashchange", () => render(manifest).catch(fail));
  await render(manifest);
}

start().catch(fail);
