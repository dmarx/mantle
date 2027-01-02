// src/core/browse.js
// @ts-check
// What Browse shows (templates/browse.jsx says what each part is), from the site's manifest and its works.
import { listHref } from "./view.js";
import { manuscriptHref } from "./manuscripts.js";
import { termHref } from "./terms.js";

const at = (...parts) => `#/${parts.map(encodeURIComponent).join("/")}`;

/** @returns {import("../components/types.ts").Given<import("../components/types.ts").BrowsePage>} */
export function browseOf(manifest, works = []) {
  return {
    docs: Boolean(manifest.docs),
    // The docs are the site's other part (views.yaml `docs`), not a kind of record entry to browse.
    kinds: manifest.views.filter((v) => v.scheme !== manifest.docs?.scheme).map(({ name, scheme, title, blurb, n }) =>
      ({ name, scheme, title, blurb, n, href: listHref({ view: name, sort: "number", dir: "asc", page: 1, filter: null }) })),
    graphs: (manifest.graphs ?? []).map(({ name, title, scheme, kind }) => ({ name, title, scheme, kind, href: at("graph", name) })),
    pages: (manifest.publication?.pages ?? []).filter((p) => p.list !== "none").map(({ name, title, list, each, terms }) =>
      ({ name, title, list, ...(each ? { terms: terms.map(({ value, label }) => ({ value, label, href: at("page", name, value) })) } : { href: at("page", name) }) })),
    terms: (manifest.terms ?? []).map(({ field, title, values, n }) => ({ field, title, used: values.filter((v) => v.n).length, n, href: termHref({ field }) })),
    manuscripts: works.map(({ work, label, chapters }) =>
      ({ work, label, chapters: chapters.length, words: chapters.reduce((sum, c) => sum + c.words, 0), href: manuscriptHref({ work }) })),
  };
}
