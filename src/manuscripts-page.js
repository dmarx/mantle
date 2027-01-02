// src/manuscripts-page.js
// @ts-check
// The manuscripts views.yaml publishes (ADR-023): a work's contents, a chapter,
// and where they cite a document. The index and a
// document's citation shard are fetched once a visit, when first needed.
import { citedGraph } from "./document-graph.js";
import { el } from "./dom.js";
import { once } from "./core/once.js";
import { followAnchors, showMarkdown } from "./safe-html.js";
import { chapterOf, citations, manuscriptHref } from "./core/manuscripts.js";
import { termHref } from "./core/terms.js";
import { shardOf, sourceOf } from "./core/view.js";

const getJSON = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
};

/** The page's manuscript functions, over the site's data folder; `start` starts the engine, which only a chapter's graph needs. */
export function manuscripts(dataURL, start) {
  const index = once(() => getJSON(new URL("manuscripts.json", dataURL)));
  const shards = new Map();
  const shard = (k) => {
    if (!shards.has(k)) shards.set(k, once(() => getJSON(new URL(`cited/${k}.json`, dataURL))));
    return shards.get(k)();
  };

  /** What a work's contents, or one of its chapters, is given: {template, given, title}.
   * @returns {Promise<{template: string, title: string, given: import("./components/types.ts").Given<import("./components/types.ts").ManuscriptPage>}>} */
  async function pageOf({ work, chapter }, manifest) {
    const ix = await index();
    const at = chapterOf(ix, work, chapter);
    const title = at.work.label;
    if (!at.chapter) {
      // The documents filed as part of the work, where the site indexes the field that says so.
      const filed = ix.field && (manifest.terms ?? []).some((t) => t.field === ix.field);
      return { template: "manuscript", title, given: { title, blurb: at.work.blurb, index: { title: "Browse", href: "#/list" },
        chapters: at.work.chapters.map((c) => ({ title: c.title, words: c.words, href: manuscriptHref({ work, chapter: c.slug }) })),
        documents: filed ? { label: `${ix.field}: ${work}`, href: termHref({ field: ix.field, value: work }) } : null } };
    }
    const r = await fetch(new URL(`../manuscripts/${encodeURIComponent(work)}/${encodeURIComponent(chapter)}.md`, dataURL));
    if (!r.ok) throw new Error(`chapter \`${chapter}\` of \`${work}\` could not be fetched: HTTP ${r.status}`);
    const path = `${ix.dir}/${work}/${chapter}.md`;
    const markdown = await r.text();
    const beside = (c) => c && { title: c.title, href: manuscriptHref({ work, chapter: c.slug }) };
    const text = showMarkdown(el("article"), markdown, manifest, dataURL, path);
    if (!text.querySelector("h1")) text.prepend(el("h1", {}, at.chapter.title));
    const graph = citedGraph(start, text, manifest.docGraph?.manuscripts, manifest);
    return { template: "chapter", title: `${at.chapter.title} · ${title}`, given: {
      title: at.chapter.title, work: { title, href: manuscriptHref({ work }) }, source: sourceOf(path, manifest), previous: beside(at.prev), next: beside(at.next),
      graph: Boolean(graph),
      draw: {
        body(node) { node.append(...text.cloneNode(true).childNodes); followAnchors(node); },
        graph: (node, _, gone) => graph(node, gone),
      } } };
  }

  /** Where the manuscripts cite a document, or null when the site publishes none. */
  async function citedIn(code) {
    const ix = await index();
    return ix.citedShards ? citations(ix, (await shard(shardOf(code, ix.citedShards)))[code] ?? []) : null;
  }

  return { pageOf, citedIn, index };
}
