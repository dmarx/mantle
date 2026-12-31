// src/browse-page.js
// Browse (`#/list`): every view of the record, the graph views, the pages and the term indexes,
// from the manifest alone. main.js adds the manuscripts.
import { listHref } from "./core/view.js";
import { el } from "./dom.js";
import { termIndexesSection } from "./terms-page.js";

// The record's views, one per scheme: what each is, and how many it lists.
export function renderViews(manifest) {
  const cards = el("ul", { class: "kinds" });
  // The docs are the site's other part (views.yaml `docs`), not a kind of record entry to browse.
  for (const v of manifest.views.filter((x) => x.scheme !== manifest.docs?.scheme)) {
    const li = el("li", { "data-view": v.name, title: v.blurb });
    if (!v.n) li.classList.add("empty");
    const head = el("div", { class: "head" });
    head.append(el("a", { class: "title", href: listHref({ view: v.name, sort: "number", dir: "asc", page: 1, filter: null }) }, v.title),
      el("span", { class: "count", "aria-label": `${v.n} documents` }, v.n));
    li.append(head, el("span", { class: "scheme" }, v.scheme), el("p", { class: "about" }, v.blurb));
    cards.append(li);
  }
  const nodes = [el("h1", {}, manifest.docs ? "Record" : "Browse"),
    el("p", { class: "blurb" }, "Every kind of document in the record, as its configuration names it. Each list sorts and filters as views.yaml declares."), cards];
  if (manifest.graphs?.length) {
    const lines = el("table", { class: "views" });
    lines.append(el("thead"), el("tbody"));
    const top = el("tr");
    // No file column: a record need not commit a markdown copy of a view, and the one
    // a view used to name may be gone (nucleation publishes none).
    for (const h of ["View", "Shape"]) top.append(el("th", { scope: "col" }, h));
    lines.tHead.append(top);
    for (const g of manifest.graphs) {
      const tr = el("tr", { "data-graph": g.name });
      const name = el("td");
      name.append(el("a", { href: `#/graph/${encodeURIComponent(g.name)}` }, g.title));
      tr.append(name, el("td", {}, g.kind === "chain" ? `lines of ${g.scheme}` : "outline"));
      lines.tBodies[0].append(tr);
    }
    nodes.push(el("h2", {}, "Lines and outlines"),
      el("p", {}, "Views that follow links: each is a query compiled from luria.yaml and run here, in your browser, when you open it."), lines);
  }
  // A page per term is listed as its title over its terms, as views.yaml's `list` says: a line each, or in a row.
  const pages = (manifest.publication?.pages ?? []).filter((p) => p.list !== "none");
  if (pages.length) {
    const list = el("ul", { class: "pages" });
    for (const p of pages) {
      const li = el("li", { "data-page": p.name });
      const to = (t) => el("a", { href: `#/page/${encodeURIComponent(p.name)}/${encodeURIComponent(t.value)}` }, t.label);
      if (!p.each) li.append(el("a", { href: `#/page/${encodeURIComponent(p.name)}` }, p.title));
      else if (p.list === "inline") li.append(`${p.title}: `, ...p.terms.flatMap((t, i) => (i ? [", ", to(t)] : [to(t)])));
      else {
        const terms = el("ul");
        for (const t of p.terms) {
          const item = el("li");
          item.append(to(t));
          terms.append(item);
        }
        li.append(p.title, " ", el("span", { class: "muted" }, p.terms.length), terms);
      }
      list.append(li);
    }
    nodes.push(el("h2", {}, "Pages"),
      el("p", {}, "Pages composed from the record's passages and queries, laid out when the site was built."), list);
  }
  nodes.push(...termIndexesSection(manifest));
  return { title: "Browse", nodes };
}
