// templates/docs.jsx
// A page of the site's documentation, where views.yaml's `docs` keeps that apart from the record: read as
// documentation rather than as a record entry, so no facts and no relations. To change it, copy this file into
// your repository and name the copy in views.yaml, `templates: {docs: PATH}`. It imports only "mantle", so the
// copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/docs" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// useEntry() gives what templates/document.jsx lists, and `docsHome`, whether this is the page the docs open on. Its
// `kind` is the docs.
import { Body, Source, useEntry } from "mantle";

export default function Docs() {
  const { title, kind, docsHome } = useEntry();
  return (
    <>
      <header className="doc-head">
        {docsHome ? <Source /> : <p className="crumbs"><a href={kind.href}>{kind.title}</a> / {title}<Source /></p>}
        <h1>{title}</h1>
      </header>
      <article className="docs-page"><Body /></article>
    </>
  );
}
