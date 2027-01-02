// src/list-page.js
// @ts-check
// What a scheme's list, a term index and a term's page are given (templates/list.jsx, terms.jsx and term.jsx say
// what each part is): the rows from the engine, where each thing leads, and the cells this draws.
import { valuesOf } from "./core/document.js";
import { renderField } from "./core/markdown.js";
import { definitionQuery, termHref, termIndexNamed, termQuery, withoutTitle } from "./core/terms.js";
import { cellValues, listHref, listQuery, viewNamed } from "./core/view.js";
import { docLink, el, named } from "./dom.js";
import { nameNote, valueNotes } from "./field-note.js";
import { linkedValues, pillNodes } from "./field-values.js";
import { showMarkdown } from "./safe-html.js";

// The pages either side of the one shown.
const paged = ({ page }, { total, pages }, href) => ({ total, page, pages,
  previous: page > 1 ? href(page - 1) : null, next: page < pages ? href(page + 1) : null });
const go = (href) => { location.hash = href; };
const html = (value, manifest) => { const t = el("template"); t.innerHTML = renderField(value, manifest.schemes); return [...t.content.childNodes]; }; // safe HTML

/** @returns {Promise<import("./components/types.ts").Given<import("./components/types.ts").ListPage>>} */
export async function listPage(db, state, manifest) {
  const view = viewNamed(manifest, state.view);
  const query = listQuery(state, manifest);
  const rows = query.total ? await db.rows(query) : [];
  // The record's own label and blurb for a filterable value, shown as the cell's tooltip.
  const meaning = new Map(view.filters.map((f) => [f.field, new Map(f.values.map((v) => [v.value, v]))]));
  // The code is the link (DP-016); the title is one only in a view that shows no code.
  const linksTitle = !view.columns.some((c) => c.name === "code");

  function cell(r, { name, ...column }) {
    const v = r[name];
    if (name === "code" || (name === "title" && linksTitle)) return { nodes: () => docLink(r.code, v) };
    if (name === "title") return { nodes: () => v ?? "" };
    if (name === "summary") return { nodes: () => (v ? html(v, manifest) : []) };
    if (cellValues(view, { name, ...column }, v, manifest)) return { nodes: () => linkedValues(view, name, cellValues(view, { name, ...column }, v, manifest)) };
    const m = meaning.get(name)?.get(v);
    return { title: m && (m.label !== m.value || m.blurb) ? `${m.label}${m.blurb ? `: ${m.blurb}` : ""}` : undefined,
      nodes() {
        const pills = pillNodes(view, name, v);
        if (pills || v === null || v === undefined) return pills ?? [];
        // The same inline markdown a document's fields get.
        const text = el("span", typeof v === "string" && v.length > 120 ? { class: "clamp" } : {});
        text.append(...html(v, manifest));
        return text;
      } };
  }
  const filtered = (filter) => listHref(state, { filter, page: 1 });
  return {
    title: view.title, scheme: view.scheme, blurb: view.blurb,
    ...paged(state, query, (page) => listHref(state, { page })), go,
    all: { n: view.n, href: filtered(null), picked: !state.filter },
    filters: view.filters.map((f) => ({ field: f.field, label: f.label, values: f.values.map((v) => ({ value: v.value, label: named(v), blurb: v.blurb, n: v.n,
      picked: state.filter?.field === f.field && state.filter.value === v.value, href: filtered({ field: f.field, value: v.value }) })) })),
    columns: view.columns.map((c) => {
      const sorted = state.sort === c.sort ? state.dir : null;
      return { name: c.name, label: c.label, sorted: c.sort ? sorted : null,
        sort: c.sort ? listHref(state, { sort: c.sort, dir: sorted === "asc" ? "desc" : "asc", page: 1 }) : null, by: c.sort };
    }),
    draw: { label(node, { name, label, sort, by }) {
      node.append(sort ? el("a", { href: sort, "data-sort": by }, label) : el("span", {}, label));
      nameNote(node.firstChild, manifest, "headers", view.scheme, name);
    } },
    rows: rows.map((r) => ({ r, fields: view.columns.map((c) => ({ name: c.name, label: c.label, value: r[c.name] })) })).map(({ r, fields }) => ({
      code: r.code, title: r.title, scheme: view.scheme, kind: view.title, fields, values: valuesOf(fields),
      draw: { value(node, { name }) {
        const { nodes, title } = cell(r, view.columns.find((c) => c.name === name));
        node.append(...[nodes()].flat());
        // A value with a note says more there than a tooltip would.
        if (!valueNotes(node, manifest, "cells", view.scheme, name) && title) node.title = title;
      } },
    })),
  };
}

/** @returns {import("./components/types.ts").Given<import("./components/types.ts").TermIndex>} */
export function termsPage({ field }, manifest) {
  const { title, blurb, n, values } = termIndexNamed(manifest, field);
  return { title, field, blurb, n, terms: values.map((v) => ({ value: v.value, label: named(v), blurb: v.blurb, n: v.n, href: termHref({ field, value: v.value }) })) };
}

/** @returns {Promise<import("./components/types.ts").Given<import("./components/types.ts").ListPage> & {term: import("./components/types.ts").Term}>} */
export async function termPage(db, state, manifest, dataURL) {
  const index = termIndexNamed(manifest, state.field);
  const query = termQuery(state, manifest);
  const definition = definitionQuery(state, manifest);
  const [rows, [defining] = []] = await Promise.all([query.total ? db.rows(query) : [], definition ? db.rows(definition) : []]);
  const term = index.values.find((v) => v.value === state.value);
  return {
    term: {
      label: term.label, value: term.value, blurb: term.blurb, code: term.code ?? null,
      index: { title: index.title, field: index.field, href: termHref({ field: index.field }) },
      // A sourced term's document, its body as its page renders it.
      definition: defining ? { code: term.code, draw: { body: (node) => showMarkdown(node, withoutTitle(defining.body), manifest, dataURL, defining.path) } } : null,
    },
    // The same as a list has (types.ts), with nothing to filter or sort by.
    title: term.label, scheme: null, blurb: term.blurb, all: null, filters: [], columns: [], go,
    ...paged(state, query, (page) => termHref({ ...state, page })),
    rows: rows.map((r) => {
      const home = manifest.views.find((v) => v.scheme === r.scheme);
      const shown = {
        // Status leads where it does in its scheme's own list: to that list filtered to it (cellValues).
        status() {
          const values = home ? cellValues(home, { name: "status", vocabulary: true, many: false }, r.status, manifest) : r.status ? [{ value: r.status, href: null }] : [];
          return values.map((s) => (s.href ? el("a", { href: s.href }, s.value) : s.value));
        },
        summary: () => (r.summary ? html(r.summary, manifest) : []),
      };
      const fields = Object.keys(shown).map((name) => ({ name, label: name, value: r[name] }));
      return { code: r.code, title: r.title, scheme: r.scheme, kind: home?.title ?? r.scheme, fields, values: valuesOf(fields),
        draw: { value: (node, { name }) => node.append(...shown[name]()) } };
    }),
  };
}
