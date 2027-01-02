// src/document-page.js
// What a document's page is given (its template's props, ADR-tmpzvrb2): what the record says of it
// (core/document.js), and the parts the page's template places and this fills in: its text, its fields' values
// and names with their notes, and its graph. They are the page's own code, so the template's bundle has no second copy.
import { documentGraph, linkedTo } from "./document-graph.js";
import { draw, drawn } from "./core/drawn.js";
import { el, named } from "./dom.js";
import { nameNote, valueNotes } from "./field-note.js";
import { pillNodes, plainValues, termLinks } from "./field-values.js";
import { documentOf } from "./core/document.js";
import { termHref, withoutTitle } from "./core/terms.js";
import { docQuery, linksQuery } from "./core/view.js";
import { followAnchors, showMarkdown } from "./safe-html.js";

/** `part` is `docs` for a page of the site's documentation, which is titled by its title alone. */
export async function documentPage({ db, code, manifest, works, dataURL, part, search }) {
  let citationsFailed = false;
  const [[doc], links, citations] = await Promise.all([db.rows(docQuery(code, manifest)), db.rows(linksQuery(code, manifest)),
    // A citation shard that fails to arrive costs its section, not the page (ADR-023).
    part === "docs" ? null : works.citedIn(code).catch((error) => {
      console.warn(`where ${code} is cited could not be fetched: ${error?.message ?? error}`);
      citationsFailed = true;
      return null;
    })]);
  if (!doc) throw new Error(`no document has code \`${code}\``);
  const given = documentOf(doc, links, manifest, { citations, citationsFailed, search });
  const view = manifest.views.find((v) => v.scheme === doc.scheme);
  const docs = part === "docs";

  // In the docs, a link to a file the site does not publish opens where the repository shows it, read from the page's source.
  const text = showMarkdown(el("div"), docs ? withoutTitle(doc.body) : doc.body, manifest, dataURL, doc.path, (docs && manifest.docs.sourceUrl) || undefined);
  // A body that opens with its own top heading titles the page with it.
  const heading = !docs && text.firstElementChild?.tagName === "H1" ? text.removeChild(text.firstElementChild) : el("h1", {}, doc.title);
  const copy = (node) => [...node.cloneNode(true).childNodes];

  function value({ name, value: v }) {
    // The scheme reads as its title, linked to its list (the code alone when it has none).
    if (name === "scheme") return [given.kind ? el("a", { href: given.kind.href }, named({ label: given.kind.title, value: doc.scheme })) : doc.scheme];
    const pills = pillNodes(view, name, v);
    // Among the facts, a field with a term index links each value to its page (ADR-019), as pills when the site shows the field as pills.
    const indexed = given.facts.some((f) => f.name === name) && (manifest.terms ?? []).some((t) => t.field === name) && (Array.isArray(v) || (v !== null && typeof v !== "object"));
    if (pills && indexed) return pills.map((pill) => {
      const a = el("a", { href: termHref({ field: name, value: pill.dataset.value }), "data-term": pill.dataset.value });
      a.append(pill);
      return a;
    });
    return pills ?? (indexed ? [termLinks(name, v)] : plainValues(v, name, doc.scheme, manifest));
  }
  const field = (f) => ({ ...f, raw: f.value,
    label: draw((node) => name(node, f.label, "infobox", f.name)),
    value: draw((node) => { node.append(...value(f)); valueNotes(node, manifest, "infobox", doc.scheme, f.name); }) });
  // A name and its note. A relation's reading is this document's own field, or the converse its scheme declares, so its scheme describes it.
  function name(node, text, place, name, label) {
    node.append(el("span", {}, text));
    nameNote(node.firstChild, manifest, place, doc.scheme, name, label);
  }
  const linked = docs ? null : linkedTo(doc, links, manifest);
  return {
    ...given, name: doc.title,
    title: drawn(() => copy(heading)),
    body: draw((node) => { node.append(...copy(text)); followAnchors(node); }, "div", { className: "body" }),
    graph: linked && draw((node, remove) => documentGraph(node, db, doc, linked, manifest, remove), "section", { className: "graph" }),
    header: given.header.map(field), facts: given.facts.map(field),
    relations: given.relations.map((g) => ({ ...g, label: draw((node) => name(node, `${g.label} (${g.links.length})`, "sidebar", g.reading, g.label)) })),
  };
}
