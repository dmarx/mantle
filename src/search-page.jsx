// src/search-page.jsx
// What a search shows (#/search…): its options and its results. main.js runs the search and hands over the
// answer. The page stays up from one search to the next, so a menu being ticked stays as it was. Loaded
// with the first search, in the files it shares with a site's templates (scripts/templates.mjs).
import { useState } from "react";
import { emptyReason, parseSearch, searchHref, talkHref } from "./core/search-route.js";
import { reactRoot } from "./react-root.jsx";
import { Filters } from "./search-filters.jsx";

const PER_PAGE = 10;

const Doc = ({ code, className }) => <a href={`#/doc/${encodeURIComponent(code)}`} data-doc={code} className={className}>{code}</a>;

function Options({ state, filters }) {
  // What the reader has asked for, ahead of the results they are looking at while the next ones are found:
  // a second tick adds to the first, however long that one's search takes.
  const [asked, setAsked] = useState(state);
  const [from, setFrom] = useState(state);
  if (from !== state) { setFrom(state); setAsked(state); }
  const go = (patch) => {
    const next = { ...asked, ...patch, page: 1 };
    setAsked(next);
    location.hash = searchHref(next);
  };
  return (
    <div className="options">
      <Filters filters={filters} picked={asked.filters} go={(picked) => go({ filters: picked })} />
      {state.engine === "blink8m" && (
        <label title="A document gains 0.3 × the score of its best-scoring linked document">
          <input type="checkbox" checked={asked.boost} onChange={(e) => go({ boost: e.target.checked })} /> Lift by links
        </label>
      )}
      {state.near && (
        <span className="chip">
          Within <select aria-label="Links away" value={asked.hops} onChange={(e) => go({ hops: Number(e.target.value) })}>
            <option value="1">1 link</option>
            <option value="2">2 links</option>
          </select> of <Doc code={state.near} /> <a href={searchHref(state, { near: null, page: 1 })} aria-label="Remove">×</a>
        </span>
      )}
    </div>
  );
}

const prompt = ({ near, hops, engine }) =>
  near ? `Type a query above to search within ${hops} link${hops > 1 ? "s" : ""} of ${near}.`
    : engine === "bm25" ? "Type a query above: BM25 ranks the documents that contain its words (stemmed, so attach finds attached)."
      : engine === "hybrid" ? "Type a query above: documents are ranked by meaning (Blink8M) and by keyword (BM25), and the two rankings merged."
        : "Type a query above: Blink8M matches it by meaning against every section of the record.";

const Pages = ({ state, answer }) => (
  <nav className="pages" aria-label="Pages">
    {state.page > 1 && <a href={searchHref(state, { page: state.page - 1 })} rel="prev">Previous</a>}
    <span role="status">{answer.total ? ` Page ${state.page} of ${answer.pages} · ${answer.total} documents ` : " No documents "}</span>
    {state.page < answer.pages && <a href={searchHref(state, { page: state.page + 1 })} rel="next">Next</a>}
  </nav>
);

function Result({ code, title, score, fused }) {
  return (
    <li>
      <Doc code={code} className="code" /><span className="doc-title">{title}</span>{" "}
      <span className="score" title={fused ? "sum of inverse ranks in the two searches" : "similarity score"}>{score.toFixed(fused ? 4 : 3)}</span>{" "}
      <a className="more" href={searchHref(parseSearch("#/search"), { like: code })}>similar</a>
    </li>
  );
}

function Results({ state, answer, talk }) {
  const why = emptyReason(state, answer);
  const fused = state.engine === "hybrid" && !state.like;
  return (
    <>
      {talk && state.q && <p><a href={talkHref(state.q)}>Ask the record this</a>, for an answer written from its documents</p>}
      <Pages state={state} answer={answer} />
      {why && <p>{why}</p>}
      <ol className="results" start={(state.page - 1) * PER_PAGE + 1}>
        {answer.results.map(([code, title, score]) => <Result key={code} {...{ code, title, score, fused }} />)}
      </ol>
      <Pages state={state} answer={answer} />
      <p className="cost">{answer.ms.toFixed(0)} ms; {(answer.bytes / 1e3).toFixed(1)} KB fetched for this page</p>
    </>
  );
}

/**
 * `state` is the route's (core/search-route.js); `filters` the index's; `answer` search.js's, or null where
 * nothing has been asked; `title` that of the document `state.like` names; `talk` whether the site offers it.
 */
export function SearchPage({ state, filters, answer, title, talk }) {
  return (
    <>
      <h1>{!answer ? "Search" : !state.like ? `Results for “${state.q}”`
        : <>Similar to <Doc code={state.like} />{title && <> <span className="doc-title">{title}</span></>}</>}</h1>
      <Options state={state} filters={filters} />
      {answer ? <Results state={state} answer={answer} talk={talk} /> : <p>{prompt(state)}</p>}
    </>
  );
}

/** Where the page is, and what puts a search into it and takes it down. */
export const node = document.createElement("div");
let root = null;
export function show(search) {
  root ??= reactRoot(node);
  root.show(<SearchPage {...search} />);
}
export function leave() {
  root?.leave();
  root = null;
}
