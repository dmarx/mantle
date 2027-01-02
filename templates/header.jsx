// templates/header.jsx
// The header above every page: the site's name, the parts of it, and the search box. To change it, copy this file into
// your repository and name the copy in views.yaml, `templates: {header: PATH}`. It imports only "mantle", so the copy
// works as it is.
// To add to it rather than change it, import it from "mantle/pages/header" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// It is written into the page when the site is built, so a reader sees it before anything loads, and React takes it
// over from there. So it must say the same in both places: what depends on the browser goes in an effect, and the
// record's own text (Markdown, Passage, useRows) isn't there yet. What a reader types before React has it is read from
// the first form's inputs, so keep their names, `q` and `engine`.
//
// useHeader() gives:
//   title, home  the site's name, and the address of its front page
//   links        its parts: [{part, label, href, title, current}]; `current` is the one the reader is in
//   repository   {label, href}; null when views.yaml names none
//   search       null on a site without search; otherwise
//     q, write(q)          what is in the box
//     engine, pick(name)   blink8m (by meaning), bm25 (by keyword) or hybrid
//     nearby, within(on)   on a document's page, {code, on}: whether to search only near it; null elsewhere
//     busy                 {progress, title} while the index downloads or a search is slow; null otherwise
//     submit()             search
//     focus(), blur()      the reader is in the box, when the index starts to download, or has left it
import { useHeader } from "mantle";

function Search() {
  const { q, write, engine, pick, nearby, within, busy, submit, focus, blur } = useHeader().search;
  return (
    <form id="search" role="search" className={busy?.progress ? "busy" : ""} onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <span className="field">
        <input name="q" type="search" placeholder="Search the record" aria-label="Search the record" value={q} onChange={(e) => write(e.target.value)} onFocus={focus} onBlur={blur} />
        <span id="busy" role="status" aria-live="polite" hidden={!busy} title={busy?.title} aria-label={busy?.title}>
          <span className="spinner" aria-hidden="true" /><span className="text">{busy?.progress}</span>
        </span>
      </span>
      <select name="engine" aria-label="Search engine" value={engine} onChange={(e) => pick(e.target.value)}
        title="Blink8M matches by meaning (the blink-8M static embedding model); BM25 by keyword; hybrid merges the two rankings">
        <option value="blink8m">by meaning</option>
        <option value="bm25">by keyword</option>
        <option value="hybrid">hybrid</option>
      </select>
      {nearby && <label id="near-here"><input type="checkbox" checked={nearby.on} onChange={(e) => within(e.target.checked)} /> within 2 links of <span>{nearby.code}</span></label>}
      <button>Search</button>
    </form>
  );
}

export default function Header() {
  const { title, home, links, repository, search } = useHeader();
  return (
    <>
      <a className="brand" href={home}>{title}</a>
      <nav>
        {links.map((l) => <a key={l.part} href={l.href} data-part={l.part} title={l.title} aria-current={l.current ? "page" : undefined}>{l.label}</a>)}
        {repository && <a data-part="repository" href={repository.href} rel="noopener" target="_blank">{repository.label}</a>}
      </nav>
      {search && <Search />}
    </>
  );
}
