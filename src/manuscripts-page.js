// src/manuscripts-page.js
// The manuscripts views.yaml publishes (ADR-023): a work's contents, a chapter,
// the Browse page's list of them, and a document's "Cited in". The index and a
// document's citation shard are fetched once a visit, when first needed.
import { besideCited } from "./document-graph.js";
import { el, sourceLink } from "./dom.js";
import { once } from "./core/once.js";
import { showMarkdown } from "./safe-html.js";
import { chapterOf, citations, manuscriptHref } from "./core/manuscripts.js";
import { termHref } from "./core/terms.js";
import { shardOf } from "./core/view.js";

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

  async function render({ work, chapter }, manifest) {
    const ix = await index();
    const at = chapterOf(ix, work, chapter);
    const crumbs = el("p", { class: "crumbs" });
    if (!at.chapter) return contents(at.work, manifest, crumbs);
    crumbs.append(el("a", { href: manuscriptHref({ work }) }, at.work.label),
      ...sourceLink(`${ix.dir}/${work}/${chapter}.md`, manifest));
    const r = await fetch(new URL(`../manuscripts/${encodeURIComponent(work)}/${encodeURIComponent(chapter)}.md`, dataURL));
    if (!r.ok) throw new Error(`chapter \`${chapter}\` of \`${work}\` could not be fetched: HTTP ${r.status}`);
    const text = el("article", { class: "body manuscript" });
    showMarkdown(text, await r.text(), manifest, dataURL, `${ix.dir}/${work}/${chapter}.md`);
    if (!text.querySelector("h1")) text.prepend(el("h1", {}, at.chapter.title));
    const nav = el("nav", { class: "chapters", "aria-label": "Chapters" });
    if (at.prev) nav.append(el("a", { rel: "prev", href: manuscriptHref({ work, chapter: at.prev.slug }) }, `← ${at.prev.title}`));
    if (at.next) nav.append(el("a", { rel: "next", href: manuscriptHref({ work, chapter: at.next.slug }) }, `${at.next.title} →`));
    return { title: `${at.chapter.title} · ${at.work.label}`, nodes: [crumbs, besideCited(start, text, manifest.docGraph?.manuscripts, manifest), nav] };
  }

  function contents(work, manifest, crumbs) {
    crumbs.append(el("a", { href: "#/list" }, "Browse"), " · Manuscript");
    const nodes = [crumbs, el("h1", {}, work.label)];
    if (work.blurb) nodes.push(el("p", { class: "blurb" }, work.blurb));
    const ol = el("ol", { class: "contents" });
    for (const c of work.chapters) {
      const li = el("li");
      li.append(el("a", { href: manuscriptHref({ work: work.work, chapter: c.slug }) }, c.title), " ",
        el("span", { class: "muted" }, `${c.words.toLocaleString()} words`));
      ol.append(li);
    }
    nodes.push(ol);
    return index().then((ix) => {
      // The documents filed as part of the work, where the site indexes the field that says so.
      if (ix.field && (manifest.terms ?? []).some((t) => t.field === ix.field)) {
        const p = el("p");
        p.append("The documents in this work: ", el("a", { href: termHref({ field: ix.field, value: work.work }) }, `${ix.field}: ${work.work}`), ".");
        nodes.push(p);
      }
      return { title: work.label, nodes };
    });
  }

  /** The aside's "Cited in" for a document, or null when the site publishes no manuscripts. */
  async function citedIn(code) {
    const ix = await index();
    if (!ix.citedShards) return null;
    const where = citations(ix, (await shard(shardOf(code, ix.citedShards)))[code] ?? []);
    const sec = el("section", { "data-cited": "" });
    sec.append(el("h2", {}, `Cited in (${where.length})`));
    if (!where.length) {
      sec.append(el("p", { class: "none" }, "No manuscript cites it"));
      return sec;
    }
    const ul = el("ul");
    for (const c of where) {
      const li = el("li");
      li.append(el("span", { class: "rel" }, c.label), el("a", { href: c.href }, c.title),
        ...(c.mentions > 1 ? [" ", el("span", { class: "muted" }, `×${c.mentions}`)] : []));
      ul.append(li);
    }
    sec.append(ul);
    return sec;
  }

  /** The Browse page's list of manuscripts: nothing when there are none. */
  async function browse() {
    const ix = await index();
    if (!ix.works.length) return [];
    const ul = el("ul", { class: "manuscripts" });
    for (const w of ix.works) {
      const li = el("li");
      const words = w.chapters.reduce((n, c) => n + c.words, 0);
      li.append(el("a", { href: manuscriptHref({ work: w.work }) }, w.label), " ",
        el("span", { class: "muted" }, `${w.chapters.length} chapter${w.chapters.length === 1 ? "" : "s"}, ${words.toLocaleString()} words`));
      ul.append(li);
    }
    return [el("h2", {}, "Manuscripts"), el("p", {}, "Works written from the record, chapter by chapter. A document's page says where they cite it."), ul];
  }

  return { render, citedIn, browse, index };
}
