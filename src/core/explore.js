// src/core/explore.js
// The graph page's routes (ADR-029): `#/explore` is the whole record in
// strata-g, and `#/explore/doc/LIT-001` what that route of the site shows.
// The part after `/explore` is a route this site serves, which the app reads
// the same way.

/** The kinds of route the graph app can open on. */
const OPENABLE = new Set(["doc", "graph", "list", "term"]);

/** The route a hash path names, or null when it is not the graph page. `parse` reads the route within. */
export function parseExploreRoute(path, query, parse) {
  const m = path.match(/^\/explore(\/.*)?$/);
  if (!m) return null;
  const at = m[1] && m[1] !== "/" ? `${m[1]}${query ? `?${query}` : ""}` : "";
  if (at && !OPENABLE.has(parse(`#${at}`).kind)) throw new Error(`the graph page opens a document, a list, a term or a graph view, not \`${at}\``);
  return { kind: "explore", at };
}

/** The graph page on what another route shows; `hash` is that route's own `#/…`. */
export const exploreHref = (hash = "") => `#/explore${hash.replace(/^#/, "")}`;

/** The app's own address for a route, relative to the site's page. */
export const appSource = (at) => `strata-g/index.html${at ? `#${at}` : ""}`;
