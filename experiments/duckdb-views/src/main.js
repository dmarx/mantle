// experiments/duckdb-views/src/main.js
// The page: start the engine, then render the route in the hash, either a
// page of the literature list or one document with its links both ways.
// Every page is a query over the record's few Parquet files; nothing is
// rendered ahead of time. Readiness is declared on <main data-render-state>,
// and every failure is written into the page.
import { connect } from "./engine.js";
import { renderField, renderMarkdown } from "./core/markdown.js";
import { LITERATURE, docQuery, linksQuery, listQuery, parseRoute } from "./core/view.js";

const view = LITERATURE;
const main = document.querySelector("main");
const content = document.querySelector("#content");
const timings = {};
window.__mantle = { view: view.name, timings, route: null };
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

  document.title = `${view.title} · mantle spike`;
  content.replaceChildren(el("h1", {}, view.title), el("label", {}, "Status "), nav, table);
  content.querySelector("label").append(filter);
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
  document.title = `${doc.code} ${doc.title} · mantle spike`;
  const text = body(doc.body, manifest.schemes);
  // A body that opens with its own top heading titles the page with it.
  const title = text.firstElementChild?.tagName === "H1" ? text.firstElementChild : el("h1", {}, doc.title);
  content.replaceChildren(el("p", {}, ""), head, title, fields, text, ...sections);
  content.firstChild.append(el("a", { href: "#/literature" }, "← Works"));
}

async function render(db, manifest) {
  const started = performance.now();
  main.dataset.renderState = "loading";
  delete main.dataset.reason;
  document.querySelector("#status").removeAttribute("role");
  const route = parseRoute(location.hash, view);
  window.__mantle.route = route;
  await (route.kind === "doc" ? renderDoc(db, route, manifest) : renderList(db, route, manifest));
  document.querySelector("#status").textContent = "";
  window.__mantle.lastRenderMs = Math.round(performance.now() - started);
  mark("firstRender");
  main.dataset.renderState = "rendered";
  scrollTo(0, 0);
}

async function start() {
  const manifestReady = fetch(new URL("manifest.json", dataURL)).then((r) => {
    if (!r.ok) throw new Error(`manifest.json: HTTP ${r.status}`);
    return r.json();
  });
  const [db, manifest] = await Promise.all([connect(dataURL), manifestReady]);
  mark("engine");
  window.addEventListener("hashchange", () => render(db, manifest).catch(fail));
  await render(db, manifest);
}

start().catch(fail);
