// src/core/hub.js
// The pages about one term of a sourced vocabulary (ADR-028), linked to each other: its
// manuscript, the document that defines it, each page published per term of its vocabulary, and the
// documents carrying it. The defining document's code is what the pages share, so a page finds the
// others through it. Pure, so the tests run it in Node.
import { manuscriptHref } from "./manuscripts.js";
import { termHref } from "./terms.js";

const plural = (n) => (n ? `${n.toLocaleString()} document${n === 1 ? "" : "s"}` : "no documents yet");

/** The code defining the term a route is about, or null when it is about none. */
export function hubCode(route, manifest, manuscripts = null) {
  const defined = (field, value) => (manifest.terms ?? []).find((t) => t.field === field)
    ?.values.find((v) => v.value === value)?.code ?? null;
  if (route.kind === "doc") return (manifest.terms ?? []).some((t) => t.values.some((v) => v.code === route.code)) ? route.code : null;
  if (route.kind === "term") return defined(route.field, route.value);
  if (route.kind === "page") {
    const page = (manifest.publication?.pages ?? []).find((p) => p.name === route.name);
    return page?.each ? page.terms.find((t) => t.value === route.term)?.code ?? null : null;
  }
  if (route.kind === "manuscript" && manuscripts?.field) return defined(manuscripts.field, route.work);
  return null;
}

/** The term `code` defines, and its pages in reading order; null when it defines none. */
export function hubLinks(code, manifest, manuscripts = null) {
  const terms = (manifest.terms ?? []).flatMap((t) => t.values.filter((v) => v.code === code).map((v) => ({ index: t, term: v })));
  if (!terms.length) return null;
  const links = [];
  for (const { index, term } of terms) {
    if (manuscripts?.field === index.field && manuscripts.works.some((w) => w.work === term.value && w.chapters.length)) {
      links.push({ kind: "read", label: "Read", href: manuscriptHref({ work: term.value }) });
    }
  }
  links.push({ kind: "doc", label: code, href: `#/doc/${encodeURIComponent(code)}` });
  for (const page of manifest.publication?.pages ?? []) {
    const term = page.each && page.terms.find((t) => t.code === code);
    if (term) links.push({ kind: "page", label: page.title, href: `#/page/${encodeURIComponent(page.name)}/${encodeURIComponent(term.value)}` });
  }
  for (const { index, term } of terms) {
    links.push({ kind: "term", label: `${index.title}: ${plural(term.n)}`, href: termHref({ field: index.field, value: term.value }) });
  }
  return { label: terms[0].term.label, links };
}
