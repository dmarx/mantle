// src/header-page.jsx
// @ts-check
// The header, from its template: as the build writes it into index.html, and as the browser takes that over.
import { useSyncExternalStore } from "react";
import { hydrateRoot } from "react-dom/client";
import { Image, Link } from "./components/index.tsx";
import { Surface } from "./components/page.ts";
import { browserSurface } from "./browser-surface.jsx";
import { START } from "./core/header.js";

const no = () => { throw new Error("the header is written before the record is read, so it can't show its text: use plain elements"); };
const surface = browserSurface(null, { base: null, show: { phrase: no, text: no, link: (href) => ({ href }) } });

/** `site` is core/header.js's `headerOf`; `store` is header.js's, which only the browser has. */
export function HeaderPage({ Template, site, store }) {
  const { part, ...bar } = useSyncExternalStore(store?.subscribe ?? (() => () => {}), store?.get ?? (() => START), () => START);
  /** @type {import("./components/types.ts").HeaderPage} */
  const given = { ...site, links: site.links.map((l) => ({ ...l, current: l.part === part })), search: site.search ? { ...bar, ...store?.actions } : null };
  return <Surface value={{ ...surface, page: { name: "header", given } }}><Template components={{ a: Link, img: Image }} /></Surface>;
}

/** Takes over the header the build wrote in `node`, keeping what the reader typed or pressed before this arrived. */
export function takeOver(node, { Template, site, store, pressed }) {
  const form = node.querySelector("form");
  const q = form?.elements.q?.value;
  const engine = form?.elements.engine?.value;
  store.change({ ...(q ? { q } : {}), ...(engine ? { engine } : {}) });
  hydrateRoot(node, <HeaderPage Template={Template} site={site} store={store} />);
  if (form?.elements.q && form.elements.q === document.activeElement) store.actions.focus();
  if (pressed()) store.actions.submit();
}
