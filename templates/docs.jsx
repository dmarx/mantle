// templates/docs.jsx
// A page of the site's documentation, where views.yaml's `docs` keeps that apart from the record: read as
// documentation rather than as a record entry, so no facts and no relations. To change it, copy this file into
// your repository and name the copy in views.yaml, `templates: {docs: PATH}`. It imports only "mantle", so the
// copy works as it is.
//
// useDocument() gives what templates/document.jsx lists, and `docsHome`, whether this is the page the docs open on.
import { Body, useDocument } from "mantle";

const Source = ({ href, label, path }) => <a className="source-link" href={href} rel="noopener" target="_blank" title={path}>Source on {label}</a>;

export default function Docs() {
  const { title, source, docsHome } = useDocument();
  const link = source && <Source {...source} />;
  return (
    <>
      <header className="doc-head">
        {docsHome ? link : <p className="crumbs"><a href="#/docs">Docs</a> / {title}{link}</p>}
        <h1>{title}</h1>
      </header>
      <article className="docs-page"><Body /></article>
    </>
  );
}
