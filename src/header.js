// src/header.js
// The header's state (templates/header.jsx shows it): which part of the site the reader is in, what is in the search
// box, and the search index's download. main.js tells it of each page; the template asks it to search.
import { START } from "./core/header.js";
import { once } from "./core/once.js";
import { parseSearch, searchHref } from "./core/search-route.js";

const mb = (b) => (b / 1e6).toFixed(1);

/** `searcher` opens the search engine, `route` is the page shown, and `soon` is asked for when a search is likely. */
export function headerState({ searcher, route, soon = () => {} }) {
  let state = START;
  const heard = new Set();
  const change = (patch) => { state = { ...state, ...patch }; for (const f of heard) f(); };
  const index = { started: false, done: false, text: "Loading the search index, once per visit…", progress: "loading index…" };
  let searching = null; // when the search being run was asked
  let focused = false;

  // While the index downloads, its progress shows in the box, so it moves nothing; a search still running after
  // 250 ms shows a bare spinner (paging, which re-ranks kept scores, is done well before that).
  function look() {
    const downloading = index.started && !index.done && (searching !== null || focused);
    const slow = searching !== null && performance.now() - searching >= 250;
    change({ busy: downloading ? { progress: index.progress, title: `${index.text}${searching !== null ? " Your search runs when it arrives." : ""}` }
      : slow ? { progress: "", title: "Searching…" } : null });
  }
  const startIndex = once(() => {
    index.started = true;
    look();
    return searcher().then((s) => s.preload((got, total) => {
      index.text = `Loading the search index: ${mb(got)} of ${mb(total)} MB, once per visit…`;
      index.progress = `index ${mb(got)} / ${mb(total)} MB`;
      look();
    })).then(() => { index.done = true; look(); });
  });
  // A head start, not the page: if it fails, the page shown stays, and the next search or focus downloads it again (once forgets a failure).
  const preload = (why = "a search") => startIndex().catch((error) => {
    index.started = false;
    look();
    console.warn(`the search index did not download ahead of ${why}: ${error?.message ?? error}`);
  });

  return {
    get: () => state,
    subscribe(f) { heard.add(f); return () => heard.delete(f); },
    change, preload,
    /** A search is being run, or (false) is not. */
    searching(on) { searching = on ? performance.now() : null; look(); if (on) setTimeout(look, 260); },
    /** The page shown: a document can be searched near, and stays picked from one document to the next. */
    at(part, here) { change({ part, nearby: here.kind === "doc" ? { code: here.code, on: state.nearby?.on ?? false } : null }); },
    // What the template asks.
    actions: {
      write: (q) => change({ q }),
      within: (on) => change({ nearby: state.nearby && { ...state.nearby, on } }),
      pick(engine) {
        const here = route();
        // On a search, another engine answers the same one; the box follows when its page is shown.
        if (here?.kind === "search" && (here.state.q || here.state.near)) location.hash = searchHref(here.state, { engine, like: null, boost: false, page: 1 });
        else change({ engine });
      },
      submit() {
        const here = route();
        const from = here?.kind === "search" ? here.state : null;
        const base = from ? { ...from, like: null, near: null, page: 1 } : parseSearch("#/search");
        location.hash = searchHref(base, { engine: state.engine, q: state.q.trim(), near: state.nearby?.on ? state.nearby.code : from?.near ?? null });
      },
      focus() { focused = true; soon(); if (state.engine !== "bm25") preload(); look(); },
      blur() { focused = false; look(); },
    },
  };
}
