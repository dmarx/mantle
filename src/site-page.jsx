// src/site-page.jsx
// @ts-check
// The pages every site has, each a template in templates/ or a site's copy of one (ADR-tmpu7xfp). A template gets what
// it shows from the hook named after its page; here is what stands behind each hook.
import { useState, useSyncExternalStore } from "react";
import { Image, Link } from "./components/index.tsx";
import { Surface } from "./components/page.ts";
import { browserSurface } from "./browser-surface.jsx";
import { emptyReason, parseSearch, searchHref, talkHref } from "./core/search-route.js";
import { reactRoot } from "./react-root.jsx";

const PER_PAGE = 10;

/** useSearch's value, over what main.js found: {state, filters, answer (search.js's, or null), likeTitle, talk}. */
function Search({ value: { state, filters, answer, likeTitle, talk }, children }) {
  // A second tick adds to the first, however long that one's search takes: to what was asked, not what is shown.
  const [asked, setAsked] = useState(state);
  const [from, setFrom] = useState(state);
  if (from !== state) { setFrom(state); setAsked(state); }
  const go = (patch) => {
    const next = { ...asked, ...patch, page: 1 };
    setAsked(next);
    location.hash = searchHref(next);
  };
  /** @type {import("./components/types.ts").SearchPage} */
  const given = {
    state, asked, likeTitle, go,
    filters: filters.filter((f) => f.values.length).map((f) => ({ ...f, picked: asked.filters[f.field] ?? [] })),
    answer: answer && { total: answer.total, page: state.page, pages: answer.pages,
      previous: state.page > 1 ? searchHref(state, { page: state.page - 1 }) : null, next: state.page < answer.pages ? searchHref(state, { page: state.page + 1 }) : null,
      ms: answer.ms, bytes: answer.bytes, why: emptyReason(state, answer),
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
  };
  return children(given);
}

/** useTalk's value, over a conversation (talk/conversation.js) that changes as it is answered. */
function Talk({ value: { conversation, title, ask }, children }) {
  const { ask: send, stop, restart, writeAnyway } = conversation;
  /** @type {import("./components/types.ts").TalkPage} */
  const given = { ...useSyncExternalStore(conversation.subscribe, conversation.get), title, ask, send, stop, restart, writeAnyway };
  return children(given);
}

const Given = ({ value, children }) => children(value);
const BEHIND = { search: Search, talk: Talk };

/**
 * The page `name`, laid out by `Template`: `show` what it is given, again and again in the same `node`, then `leave`.
 * One search after another is the same page, moved on; any other page is made afresh each time.
 */
export function sitePage(name, Template, { base, show }) {
  const node = document.createElement("div");
  const surface = browserSurface(null, { base, show });
  const Behind = BEHIND[name] ?? Given;
  let root = null;
  let shown = 0;
  return {
    node,
    show(value) {
      root ??= reactRoot(node);
      root.show(
        <Behind key={name === "search" ? name : (shown += 1)} value={value}>
          {(given) => <Surface value={{ ...surface, page: { name, given } }}><Template components={{ a: Link, img: Image }} /></Surface>}
        </Behind>);
    },
    leave() { root?.leave(); root = null; },
  };
}
