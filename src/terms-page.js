// src/terms-page.js
// A term index's two pages (core/terms.js has their routes and queries): the index, a field's terms with
// what each means and how many documents carry it, and a term's page: its definition (a sourced term's
// document, or a declared term's blurb), then the documents carrying it, across schemes.
import { docLink, el, named } from "./dom.js";
import { renderField, renderMarkdown } from "./core/markdown.js";
import { definitionQuery, termHref, termIndexNamed, termQuery, termsDefinedBy, withoutTitle } from "./core/terms.js";
import { cellValues } from "./core/view.js";

/** A document's values of a term-indexed field, each a link to its term's page. */
export function termLinks(field, value) {
  const span = el("span", { class: "terms" });
  (Array.isArray(value) ? value : [value]).forEach((v, i) => {
    if (i) span.append(", ");
    span.append(el("a", { href: termHref({ field, value: String(v) }), "data-term": String(v) }, String(v)));
  });
  return span;
}

const kindOf = (manifest) => new Map(manifest.views.map((v) => [v.scheme, v.title]));

/** The term indexes, for the Browse page: [] when the site has none. */
export function termIndexesSection(manifest) {
  if (!manifest.terms?.length) return [];
  const table = el("table", { class: "views" });
  table.append(el("thead"), el("tbody"));
  const head = el("tr");
  for (const h of ["Index", "Field", "Terms", "Documents"]) head.append(el("th", { scope: "col" }, h));
  table.tHead.append(head);
  for (const t of manifest.terms) {
    const tr = el("tr", { "data-terms": t.field });
    const name = el("td");
    name.append(el("a", { href: termHref({ field: t.field }) }, t.title));
    tr.append(name, el("td", { class: "code" }, t.field), el("td", { class: "n" }, t.values.filter((v) => v.n).length),
      el("td", { class: "n" }, t.n));
    table.tBodies[0].append(tr);
  }
  return [el("h2", {}, "Terms"),
    el("p", {}, "A page per value of a field, listing every document that carries it, whatever its kind."), table];
}

export function renderTermIndex({ field }, manifest) {
  const index = termIndexNamed(manifest, field);
  const table = el("table", { class: "views" });
  table.append(el("thead"), el("tbody"));
  const head = el("tr");
  for (const h of ["Term", "Documents", "What it means"]) head.append(el("th", { scope: "col" }, h));
  table.tHead.append(head);
  for (const v of index.values) {
    const tr = el("tr", { "data-term": v.value });
    const name = el("td");
    name.append(el("a", { href: termHref({ field, value: v.value }) }, named(v)));
    tr.append(name, el("td", { class: "n" }, v.n), el("td", {}, v.blurb));
    table.tBodies[0].append(tr);
  }
  const heading = el("h1", {}, index.title);
  heading.append(" ", el("span", { class: "code" }, field));
  return { title: `${index.title}`, nodes: [heading, el("p", { class: "blurb" }, index.blurb),
    el("p", {}, `${index.n} documents carry this field, under ${index.values.filter((v) => v.n).length} of its ${index.values.length} terms.`), table] };
}

export async function renderTerm(db, state, manifest) {
  const index = termIndexNamed(manifest, state.field);
  const query = termQuery(state, manifest);
  const { total, pages } = query;
  const definition = definitionQuery(state, manifest);
  const [rows, [defining] = []] = await Promise.all([total ? db.rows(query) : [], definition ? db.rows(definition) : []]);
  const term = index.values.find((v) => v.value === state.value);
  const kinds = kindOf(manifest);

  const table = el("table");
  const tr = el("tr");
  for (const h of ["Code", "Kind", "Title", "Status", "Summary"]) tr.append(el("th", { scope: "col" }, h));
  table.append(el("thead"), el("tbody"));
  table.tHead.append(tr);
  for (const r of rows) {
    const row = el("tr", { "data-code": r.code });
    const code = el("td", { class: "code" });
    code.append(docLink(r.code));
    const title = el("td");
    title.append(r.title ?? ""); // the code beside it is the link (DP-016)
    const summary = el("td");
    summary.innerHTML = r.summary ? renderField(r.summary, manifest.schemes) : ""; // safe HTML, as on a document's page
    // Status leads where it does in its scheme's own list: to that list filtered to it (cellValues).
    const status = el("td");
    const home = manifest.views.find((v) => v.scheme === r.scheme);
    for (const x of (home && cellValues(home, { name: "status", vocabulary: true, many: false }, r.status, manifest)) ?? []) {
      status.append(x.href ? el("a", { href: x.href }, x.value) : x.value);
    }
    if (!home && r.status) status.append(r.status);
    row.append(code, el("td", {}, kinds.get(r.scheme) ?? r.scheme), title, status, summary);
    table.tBodies[0].append(row);
  }
  const nav = el("nav", { id: "pages", "aria-label": "Pages" });
  if (state.page > 1) nav.append(el("a", { href: termHref({ ...state, page: state.page - 1 }), rel: "prev" }, "Previous"));
  nav.append(el("span", { role: "status" }, total ? ` Page ${state.page} of ${pages} · ${total} documents ` : " No documents "));
  if (state.page < pages) nav.append(el("a", { href: termHref({ ...state, page: state.page + 1 }), rel: "next" }, "Next"));

  const heading = el("h1", {}, term.label);
  if (term.label.toLowerCase() !== term.value.toLowerCase()) heading.append(" ", el("span", { class: "code" }, term.value));
  const up = el("p", {}, "A term of ");
  up.append(el("a", { href: termHref({ field: index.field }) }, index.title));
  if (term.code) up.append(", defined by ", docLink(term.code)); // a sourced vocabulary's term is a document
  up.append(".");
  // The definition first: a sourced term's document, its body as its page renders it (safe HTML); a declared
  // term's blurb. Then the documents filed under it.
  const meaning = [];
  if (defining) {
    const body = el("div", { class: "body definition" });
    body.innerHTML = renderMarkdown(withoutTitle(defining.body), manifest.schemes);
    meaning.push(body);
  } else if (term.blurb) meaning.push(el("p", { class: "blurb" }, term.blurb));
  const listed = el("h2", {}, `Filed under ${term.label}`);
  return { title: `${term.label} · ${index.title}`, nodes: [heading, up, ...meaning, listed, nav, table] };
}

/** On a document that defines terms (a sourced vocabulary's), links to their pages: [] for any other. */
export function definedTerms(manifest, code) {
  const terms = termsDefinedBy(manifest, code);
  if (!terms.length) return [];
  const p = el("p", { class: "defines" }, "Defines ");
  terms.forEach((t, i) => {
    if (i) p.append(", ");
    p.append(el("a", { href: termHref(t), "data-term": t.value }, `${t.label}`), ` in ${t.title}`);
  });
  p.append(".");
  return [p];
}
