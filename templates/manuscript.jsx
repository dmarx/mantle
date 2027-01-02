// templates/manuscript.jsx
// A manuscript's contents (#/manuscript/WORK). To change it, copy this file into your repository and name the copy in
// views.yaml, `templates: {manuscript: PATH}`. It imports nothing, so the copy works as it is.
//
// It is given, as props:
//   title, blurb
//   chapters    [{title, words, href}]
//   documents   the documents filed as part of it, where the site indexes them: {label, href}; null where it doesn't

export default function Manuscript({ title, blurb, chapters, documents }) {
  return (
    <>
      <p className="crumbs"><a href="#/list">Browse</a> · Manuscript</p>
      <h1>{title}</h1>
      {blurb && <p className="blurb">{blurb}</p>}
      <ol className="contents">{chapters.map((c) => (
        <li key={c.href}><a href={c.href}>{c.title}</a> <span className="muted">{c.words.toLocaleString()} words</span></li>
      ))}</ol>
      {documents && <p>The documents in this work: <a href={documents.href}>{documents.label}</a>.</p>}
    </>
  );
}
