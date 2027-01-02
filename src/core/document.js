// src/core/document.js
// @ts-check
// What a document's page is given to show (templates/document.jsx says what each part is), from its row, its
// links and the site's manifest.
import { groupLinks } from "./links.js";
import { parseSearch, searchHref } from "./search-route.js";
import { termHref, termsDefinedBy } from "./terms.js";
import { docLayout, listHref, sourceOf } from "./view.js";

/** The view listing a scheme's documents, and its address; null when the site lists none. */
export function kindOf(scheme, manifest) {
  const view = manifest.views.find((v) => v.scheme === scheme);
  return view ? { title: view.title, href: listHref({ view: view.name, sort: "number", dir: "asc", page: 1, filter: null }) } : null;
}

/** Fields' values by their names, for a template that reads one rather than shows it. */
export const valuesOf = (fields) => Object.fromEntries(fields.map((f) => [f.name, f.value]));

const linked = ({ other, other_title }) => ({ code: other, title: other_title });

/** `citations` is where manuscripts cite it, null where the site has none; `citationsFailed`, that it couldn't be fetched.
 * @returns {import("../components/types.ts").Given<import("../components/types.ts").DocumentEntry>} */
export function documentOf(doc, links, manifest, { citations = null, citationsFailed = false, search = false } = {}) {
  const { code, title, scheme, path } = doc;
  // Which fields go where is the site's views.yaml (ADR-017).
  const layout = docLayout(manifest.views.find((v) => v.scheme === scheme), JSON.parse(doc.frontmatter), scheme);
  const field = ([name, value]) => ({ name, value, label: manifest.labels?.[scheme]?.[name] ?? name.replaceAll("_", " ") });
  // Each link under how it reads from here (links.js). One with no declared converse has no name read
  // backwards, so it is listed as linking here.
  const { named, unnamed } = groupLinks(links);
  const to = (more) => searchHref(parseSearch("#/search"), { like: code, ...more });
  // Every field it has, and the names its scheme declares, whatever views.yaml shows.
  const fields = Object.entries({ scheme, ...JSON.parse(doc.frontmatter) }).filter(([, v]) => v !== null && v !== undefined && v !== "").map(field);
  return {
    code, title, scheme,
    kind: kindOf(scheme, manifest),
    source: sourceOf(path, manifest),
    fields, values: valuesOf(fields),
    declares: Object.keys(manifest.labels?.[scheme] ?? {}),
    header: layout.header.map(field),
    facts: layout.facts.map(field),
    relations: named.map(({ reading, label, links: group }) => ({ reading, label, links: group.map(linked) })),
    linkedFrom: unnamed.map((l) => ({ relation: l.relation, ...linked(l) })),
    defines: termsDefinedBy(manifest, code).map((t) => ({ value: t.value, label: t.label, index: t.title, href: termHref(t) })),
    citations, citationsFailed,
    similar: search ? { all: to(), linked: to({ near: code }) } : null,
    graph: false, // the page that draws one says so (document-page.js)
    docsHome: manifest.docs?.home === code,
  };
}
