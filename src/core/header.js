// src/core/header.js
// What the header above every page is given (templates/header.jsx says what each part is), as far as the build knows it:
// the same facts are written into index.html with the header itself (shell.js), for the browser to go on from. Pure.
import { siteTitle } from "./view.js";

/** The site's name and where its bar leads. `search` and `talk` are whether the site has them. */
export function headerOf(manifest, { search = false, talk = false } = {}) {
  const { docs, repository } = manifest;
  return {
    title: siteTitle(manifest),
    home: "#/",
    links: [
      docs && { part: "docs", label: "Docs", href: "#/docs" },
      { part: "record", label: docs ? "Record" : "Browse", href: "#/list", title: "Every kind of document in the record, each a list to sort and filter" },
      talk && { part: "talk", label: "Talk", href: "#/talk" },
    ].filter(Boolean),
    repository: repository ? { label: repository.label, href: repository.url } : null,
    search,
  };
}

/** The header before anything is asked: what the build writes, and what the browser starts from. */
export const START = { part: null, q: "", engine: "blink8m", nearby: null, busy: null };
