// src/site-page.jsx
// The pages every site has, each a template in templates/ or a site's copy of one (ADR-tmpu7xfp). A template gets what
// it shows from the hook named after its page; here is what stands behind each hook.
import { useState } from "react";
import { Surface } from "./components/index.jsx";
import { browserSurface } from "./browser-surface.jsx";
import { emptyReason, parseSearch, searchHref, talkHref } from "./core/search-route.js";
import { placed } from "./drawn-nodes.jsx";
import { reactRoot } from "./react-root.jsx";

const PER_PAGE = 10;

/** The search page's props, from what main.js found: {state, filters, answer (search.js's, or null), title, talk}. */
function Search({ value: { state, filters, answer, title, talk }, children }) {
  // A second tick adds to the first, however long that one's search takes: to what was asked, not what is shown.
  const [asked, setAsked] = useState(state);
  const [from, setFrom] = useState(state);
  if (from !== state) { setFrom(state); setAsked(state); }
  const go = (patch) => {
    const next = { ...asked, ...patch, page: 1 };
    setAsked(next);
    location.hash = searchHref(next);
  };
  return children({
    state, asked, title, go,
    filters: filters.filter((f) => f.values.length).map((f) => ({ ...f, picked: asked.filters[f.field] ?? [] })),
    answer: answer && { total: answer.total, pages: answer.pages, ms: answer.ms, bytes: answer.bytes, why: emptyReason(state, answer),
      first: (state.page - 1) * PER_PAGE + 1, results: answer.results.map(([code, name, score]) => ({ code, title: name, score })) },
    talk: talk && state.q ? talkHref(state.q) : null,
    pick(field, values) {
      // In the menu's order, so one choice of values has one address.
      const ordered = filters.find((f) => f.field === field).values.map((v) => v.value).filter((v) => values.includes(v));
      const { [field]: _, ...rest } = asked.filters;
      go({ filters: ordered.length ? { ...rest, [field]: ordered } : rest });
    },
    href: (patch) => searchHref(state, patch),
    similar: (code) => searchHref(parseSearch("#/search"), { like: code }),
  });
}

// Any other page's props are what main.js gives, with what it drew as nodes.
function Given({ value, children }) {
  const [given] = useState(() => placed(value));
  return children(given);
}

/**
 * The page `name`, laid out by `Template`: `show` what it is given, again and again in the same `node`, then `leave`.
 * One search after another is the same page, moved on; any other page is made afresh each time.
 */
export function sitePage(name, Template, { base, show }) {
  const node = document.createElement("div");
  const surface = browserSurface({ term: null, rows: {}, passages: {}, images: {} }, { base, show });
  const Behind = name === "search" ? Search : Given;
  let root = null;
  let shown = 0;
  return {
    node,
    show(value) {
      root ??= reactRoot(node);
      root.show(
        <Behind key={name === "search" ? name : (shown += 1)} value={value}>
          {(given) => <Surface value={surface}><Template {...given} /></Surface>}
        </Behind>);
    },
    leave() { root?.leave(); root = null; },
  };
}
