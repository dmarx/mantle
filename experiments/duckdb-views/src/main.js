// experiments/duckdb-views/src/main.js
// The page: start the engine, register the view's Parquet file by URL (so
// DuckDB reads it with HTTP range requests, never whole unless it must),
// then render one page of rows per hash state. Readiness is declared on
// <main data-render-state>, and every failure is written into the page.
import * as duckdb from "@duckdb/duckdb-wasm";
import { LITERATURE, countQuery, keysQuery, parseState, rowsQuery, statusQuery } from "./core/view.js";

const view = LITERATURE;
const main = document.querySelector("main");
const timings = {};
window.__mantle = { view: view.name, timings, state: null };

const mark = (name) => {
  timings[name] = Math.round(performance.now());
};

function fail(why) {
  main.dataset.renderState = "error";
  main.dataset.reason = String(why?.message ?? why);
  const box = document.querySelector("#status");
  box.setAttribute("role", "alert");
  box.textContent = `This view could not be shown: ${main.dataset.reason}`;
}
window.addEventListener("error", (e) => fail(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => fail(e.reason));

function probe() {
  if (typeof WebAssembly !== "object") throw new Error("this browser has no WebAssembly, which the query engine needs");
  if (typeof Worker !== "function") throw new Error("this browser has no Web Workers, which the query engine runs in");
}

async function engine() {
  probe();
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: "./duckdb-mvp.wasm", mainWorker: "./duckdb-browser-mvp.worker.js" },
    eh: { mainModule: "./duckdb-eh.wasm", mainWorker: "./duckdb-browser-eh.worker.js" },
  });
  const worker = new Worker(bundle.mainWorker);
  const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING), worker);
  await db.instantiate(bundle.mainModule);
  // `?io=direct` turns off DuckDB's read-ahead buffering, to compare.
  const params = new URLSearchParams(location.search);
  const direct = params.get("io") === "direct";
  // `?data=data10` reads another data directory (the scale test's copies).
  const dir = params.get("data") ?? "data";
  if (!/^data\w*$/.test(dir)) throw new Error(`data directory \`${dir}\` is not one this page reads`);
  for (const file of [view.file, view.index]) {
    await db.registerFileURL(file, new URL(`${dir}/${file}`, location.href).href,
      duckdb.DuckDBDataProtocol.HTTP, direct);
  }
  mark("engine");
  return db.connect();
}

const rows = async (conn, sql) => (await conn.query(sql)).toArray().map((r) => r.toJSON());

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

async function render(conn, statuses) {
  const started = performance.now();
  main.dataset.renderState = "loading";
  const state = parseState(location.hash, view);
  window.__mantle.state = state;
  const [{ n }] = await rows(conn, countQuery(view, state));
  const total = Number(n);
  const pages = Math.max(1, Math.ceil(total / view.pageSize));
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);
  const keys = (await rows(conn, keysQuery(view, state))).map((r) => Number(r[view.key]));
  const sql = rowsQuery(view, keys);
  const byKey = new Map((sql ? await rows(conn, sql) : []).map((r) => [Number(r[view.key]), r]));
  const list = keys.map((k) => byKey.get(k));

  const table = document.querySelector("table");
  table.replaceChildren(el("thead"), el("tbody"));
  table.tHead.append(header(state));
  table.tBodies[0].append(body(list));

  const filter = document.querySelector("#filter");
  filter.replaceChildren(el("option", { value: "" }, `All statuses (${statuses.reduce((a, s) => a + Number(s.n), 0)})`));
  for (const s of statuses) {
    const opt = el("option", { value: s.status }, `${s.status} (${s.n})`);
    if (s.status === state.status) opt.selected = true;
    filter.append(opt);
  }

  const nav = document.querySelector("#pages");
  nav.replaceChildren();
  if (state.page > 1) nav.append(el("a", { href: href(state, { page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, ` Page ${state.page} of ${pages} · ${total} works `));
  if (state.page < pages) nav.append(el("a", { href: href(state, { page: state.page + 1 }), rel: "next" }, "Next"));

  window.__mantle.lastRenderMs = Math.round(performance.now() - started);
  if (!timings.firstRows) mark("firstRows");
  main.dataset.renderState = "rendered";
}

async function start() {
  const conn = await engine();
  const statuses = await rows(conn, statusQuery(view));
  document.querySelector("#filter").addEventListener("change", (e) => {
    location.hash = href(parseState(location.hash, view), { status: e.target.value, page: 1 });
  });
  window.addEventListener("hashchange", () => render(conn, statuses).catch(fail));
  await render(conn, statuses);
}

start().catch(fail);
