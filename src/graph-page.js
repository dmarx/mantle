// src/graph-page.js
// What a graph view's page is given (templates/graph.jsx): a chain or a pattern outline (ADR-010). The view's SQL,
// compiled from the record's configuration at build time, is run here over the three graph files, and laid out
// as the markdown luria writes for the same view.
import { drawn } from "./core/drawn.js";
import { chainMarkdown, outlineMarkdown } from "./core/graph-layout.js";
import { renderMarkdown } from "./core/markdown.js";
import { plainRow } from "./core/plain.js";
import { graphNamed, graphQueries } from "./core/view.js";
import { el } from "./dom.js";

export async function graphPage(db, { name }, manifest) {
  const view = graphNamed(manifest, name);
  const q = graphQueries(view);
  const loading = performance.now();
  for (const step of q.load) await db.rows(step);
  const started = performance.now();
  const rows = (await db.rows(q.rows)).map(plainRow);
  const counts = [];
  for (const c of q.counts) counts.push(Number((await db.rows(c))[0].n));
  const ms = Math.round(performance.now() - started);
  const link = (code) => `#/doc/${encodeURIComponent(code)}`;
  const markdown = view.kind === "chain" ? chainMarkdown(view, rows, { link }) : outlineMarkdown(view, rows, counts, { link });
  // check-graph.mjs --url compares it with the same view run in Node
  window.__mantle.graph = { name, rows: rows.length, queryMs: ms, loadMs: Math.round(started - loading), markdown };
  const html = renderMarkdown(markdown, manifest.schemes);
  return { title: view.title, rows: rows.length, ms, sql: [view.sql, ...(view.counts ?? [])].join(";\n\n"),
    body: drawn(() => { const t = el("template"); t.innerHTML = html; return [...t.content.childNodes]; }, "article", { className: "body graph" }) };
}
