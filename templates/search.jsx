// templates/search.jsx
// The search page (#/search…). To change it, copy this file into your repository and name the copy in
// views.yaml, `templates: {search: PATH}`. It imports only "mantle" and React, so the copy works as it is.
//
// It is given, as props:
//   state    the search shown: {q, engine, like, near, hops, boost, filters, page}
//   asked    the same, as last asked for: ahead of `state` while the next results are being found
//   filters  the menus views.yaml's `search.filters` names: [{field, label, values: [{value, label, n}], picked}]
//   answer   {results: [{code, title, score}], total, pages, first, why, ms, bytes}; null before anything is asked
//   title    the title of the document `state.like` names
//   talk     the address that asks the record this in conversation, where the site offers that
//   go(patch), pick(field, values)    search again, from the first page
//   href(patch), similar(code)        the addresses of other searches
// The page stays up from one search to the next, so a menu being ticked stays open.
import { useEffect, useRef, useState } from "react";
import { Doc } from "mantle";

const FIND_FROM = 12; // a menu longer than this has a box to narrow it by

function Filter({ field, label, values, picked, pick }) {
  const menu = useRef(null);
  const [find, setFind] = useState("");
  // A click anywhere else closes a menu, as it does a select.
  useEffect(() => {
    const outside = (e) => { if (!menu.current.contains(e.target)) menu.current.open = false; };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const close = () => { menu.current.open = false; menu.current.querySelector("summary").focus(); };
  const tick = (value, ticked) => pick(field, ticked ? [...picked, value] : picked.filter((v) => v !== value));
  const names = values.filter((v) => picked.includes(v.value)).map((v) => v.label);
  const wanted = find.trim().toLowerCase();
  return (
    <details ref={menu} className={names.length ? "filter on" : "filter"} data-filter={field} name="search-filter"
      onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <summary>{label}: {!names.length ? "all" : names.length > 2 ? `${names.length} picked` : names.join(", ")}</summary>
      <div className="values" role="group" aria-label={label}>
        {values.length > FIND_FROM && (
          <input type="search" placeholder="Narrow the list" aria-label={`Narrow the list of ${label}`} value={find} onChange={(e) => setFind(e.target.value)} />
        )}
        <ul>
          {values.map((v) => (
            <li key={v.value} hidden={!`${v.label} ${v.value}`.toLowerCase().includes(wanted)}>
              <label title={v.label === v.value ? undefined : v.value}>
                <input type="checkbox" value={v.value} checked={picked.includes(v.value)} onChange={(e) => tick(v.value, e.target.checked)} />
                <span>{v.label}</span><span className="muted">{v.n.toLocaleString()}</span>
              </label>
            </li>
          ))}
        </ul>
        <button type="button" className="clear" disabled={!names.length} onClick={() => { close(); pick(field, []); }}>Clear</button>
      </div>
    </details>
  );
}

function Options({ state, asked, filters, go, href, pick }) {
  return (
    <div className="options">
      {filters.map((f) => <Filter key={f.field} {...f} pick={pick} />)}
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
          </select> of <Doc code={state.near} /> <a href={href({ near: null, page: 1 })} aria-label="Remove">×</a>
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

function Pages({ state: { page }, answer: { total, pages }, href }) {
  return (
    <nav className="pages" aria-label="Pages">
      {page > 1 && <a href={href({ page: page - 1 })} rel="prev">Previous</a>}
      <span role="status">{total ? ` Page ${page} of ${pages} · ${total} documents ` : " No documents "}</span>
      {page < pages && <a href={href({ page: page + 1 })} rel="next">Next</a>}
    </nav>
  );
}

function Results({ state, answer, talk, similar, href }) {
  const fused = state.engine === "hybrid" && !state.like;
  return (
    <>
      {talk && <p><a href={talk}>Ask the record this</a>, for an answer written from its documents</p>}
      <Pages {...{ state, answer, href }} />
      {answer.why && <p>{answer.why}</p>}
      <ol className="results" start={answer.first}>
        {answer.results.map(({ code, title, score }) => (
          <li key={code}>
            <Doc code={code} className="code" /><span className="doc-title">{title}</span>{" "}
            <span className="score" title={fused ? "sum of inverse ranks in the two searches" : "similarity score"}>{score.toFixed(fused ? 4 : 3)}</span>{" "}
            <a className="more" href={similar(code)}>similar</a>
          </li>
        ))}
      </ol>
      <Pages {...{ state, answer, href }} />
      <p className="cost">{answer.ms.toFixed(0)} ms; {(answer.bytes / 1e3).toFixed(1)} KB fetched for this page</p>
    </>
  );
}

export default function Search(search) {
  const { state, answer, title } = search;
  return (
    <>
      <h1>{!answer ? "Search" : !state.like ? `Results for “${state.q}”`
        : <>Similar to <Doc code={state.like} />{title && <> <span className="doc-title">{title}</span></>}</>}</h1>
      <Options {...search} />
      {answer ? <Results {...search} /> : <p>{prompt(state)}</p>}
    </>
  );
}
