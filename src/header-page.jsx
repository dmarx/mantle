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

/**
 * Takes over the header the build wrote in `node`, keeping what the reader typed or pressed before this arrived.
 * The header is not the page (main.js writes an error nobody caught over that), so what goes wrong here stays here:
 * one that something changed meanwhile, a translation or an extension, is drawn again, and one whose
 * template fails goes back to what the build wrote, where a search still works.
 */
export function takeOver(node, { Template, site, store, pressed }) {
  const box = () => { const { q, engine } = node.querySelector("form")?.elements ?? {}; return { q: q?.value ?? "", engine: engine?.value ?? START.engine }; };
  const written = [...node.cloneNode(true).childNodes];
  const focused = node.contains(document.activeElement) && document.activeElement.name === "q";
  // Only what the reader changed: a search's own address may have said the rest by now.
  store.change(Object.fromEntries(Object.entries(box()).filter(([k, v]) => v !== START[k])));
  const root = hydrateRoot(node, <HeaderPage Template={Template} site={site} store={store} />, {
    onRecoverableError: (error) => console.warn(`the header was not as the build wrote it, and was drawn again: ${error.message}`),
    onUncaughtError(error) {
      console.warn(`the header's template failed, so it is as the build wrote it: ${error?.message ?? error}`);
      // React is still at work when it says so.
      queueMicrotask(() => {
        root.unmount();
        node.replaceChildren(...written);
        node.addEventListener("submit", (e) => { e.preventDefault(); store.change(box()); store.actions.submit(); });
      });
    },
  });
  if (focused) store.actions.focus();
  if (pressed()) store.actions.submit();
}
