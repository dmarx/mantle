// templates/manuscript.jsx
// A manuscript's contents (#/manuscript/WORK). To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {manuscript: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/manuscript" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// useManuscript() gives:
//   title, blurb
//   index       the page that lists them all: {title, href}
//   chapters    [{title, words, href}]
//   documents   the documents filed as part of it, where the site indexes them: {label, href}; null where it doesn't
import { useManuscript } from "mantle";

export default function Manuscript() {
  const { title, blurb, index, chapters, documents } = useManuscript();
  return (
    <>
      <p className="crumbs"><a href={index.href}>{index.title}</a> · Manuscript</p>
      <h1>{title}</h1>
      {blurb && <p className="blurb">{blurb}</p>}
      <ol className="contents">{chapters.map((c) => (
        <li key={c.href}><a href={c.href}>{c.title}</a> <span className="muted">{c.words.toLocaleString()} words</span></li>
      ))}</ol>
      {documents && <p>The documents in this work: <a href={documents.href}>{documents.label}</a>.</p>}
    </>
  );
}
