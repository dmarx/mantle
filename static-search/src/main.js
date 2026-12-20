// experiments/static-search/web/src/main.js
// The page: a query in the hash (#q=...), its results, and what it cost.
// <main data-render-state> is idle, rendering, rendered or error (ADR-007);
// window.__mantle exposes search for check.mjs and measure.mjs.
// The index downloads as soon as the page opens; a spinner shows its
// progress, and shows again while a query runs.
import { connect } from "./search.js";

const params = new URLSearchParams(location.search);
const DATA = params.get("data") ?? "data/";
const DOC = params.get("doc") ?? "../duckdb-views/#/doc/";
const NPROBE = params.has("nprobe") ? Number(params.get("nprobe")) : undefined;
const main = document.querySelector("main");
const form = document.querySelector("form");
const input = form.querySelector("input");
const out = document.querySelector("#results");
const stats = document.querySelector("#stats");
const busy = document.querySelector("#busy");
const busyText = busy.querySelector(".text");
const loading = { done: false, text: "Loading the search index…" };
const spin = (text) => { busy.hidden = !text; busyText.textContent = text ?? ""; };
const showBusy = () => spin(main.dataset.renderState === "rendering"
  ? (loading.done ? "Searching…" : `${loading.text} Your search runs when it arrives.`)
  : (loading.done ? null : loading.text));
const state = (s) => { main.dataset.renderState = s; showBusy(); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const query = () => new URLSearchParams(location.hash.slice(1)).get("q") ?? "";

const engine = connect(DATA);
window.__mantle = { engine, query: null };
const mb = (b) => (b / 1e6).toFixed(1);
engine.then(({ preload }) => preload((got, total) => {
  loading.text = `Loading the search index: ${mb(got)} of ${mb(total)} MB, once per visit…`;
  showBusy();
})).then(() => { loading.done = true; showBusy(); }, (e) => {
  loading.done = true;
  spin(null);
  stats.textContent = `The search index failed to load: ${e.message}`;
});

async function render() {
  const q = query();
  input.value = q;
  window.__mantle.query = q;
  if (!q.trim()) { out.innerHTML = ""; stats.textContent = ""; state("idle"); return; }
  state("rendering");
  try {
    const { search, fetched, manifest } = await engine;
    const r = await search(q, { nprobe: NPROBE });
    if (query() !== q) return; // a newer query took over
    window.__mantle.last = { ms: r.ms, bytes: r.bytes, requests: r.requests, stages: r.stages };
    out.innerHTML = r.results.length
      ? r.results.map(([code, title, s]) => `<li><a href="${esc(DOC + encodeURIComponent(code))}">${esc(code)}</a> ${esc(title)} <span class="score">${s.toFixed(3)}</span></li>`).join("")
      : "<li>No known words in that query.</li>";
    const probed = manifest.clusters.length > 1 ? `, ${r.clusters.length} of ${manifest.clusters.length} clusters probed` : "";
    stats.textContent = `${r.ids.length} tokens${probed}; this query fetched ${(r.bytes / 1e3).toFixed(1)} KB in ${r.requests} requests, ${r.ms.toFixed(0)} ms (visit total ${(fetched.bytes / 1e3).toFixed(0)} KB)`;
    state("rendered");
  } catch (e) {
    out.innerHTML = `<li class="error">${esc(e.message)}</li>`;
    state("error");
    throw e;
  }
}

form.addEventListener("submit", (e) => { e.preventDefault(); location.hash = new URLSearchParams({ q: input.value }).toString(); });
addEventListener("hashchange", render);
render();
