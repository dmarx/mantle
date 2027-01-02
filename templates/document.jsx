// templates/document.jsx
// A document's page (#/doc/CODE). To change it, copy this file into your repository and name the copy in
// views.yaml, `templates: {document: PATH}`. It imports only "mantle" and React, so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/document" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// It is made of mantle's components for an entry of the record, each about the document shown:
//   <Title/>, <Body/>, <Graph/>, and <Source/>, a link to its file in the repository
//   <Field name="status"/>      one field's value, or nothing when it has none
//   <Fields in="facts"/>        its fields, as views.yaml's `document` places them, in the `header` or the `facts`
//   <Relations only="extends"/> what it is linked to, each relation named as it reads from here; `only` and `except` are optional
//   <Backlinks/>                what links here by a relation with no name read from here
// Fields, Relations and Backlinks each take a function instead, to show one field, relation or link your own way;
// <Label of={it}/> and <Value of={it}/> are its name and value with their notes. All take `as`, the element around what
// they show, and its attributes; <Source/>, a link, takes a link's.
//
// useEntry() gives the same as data, and what only this page has:
//   code, title, scheme
//   kind         the list of its kind: {title, href}; null when the site has none
//   source       its file in the repository: {href, label, path}; null when that is shown nowhere
//   fields, header, facts   [{name, label, value}]: all it has, then those views.yaml places
//   relations    [{reading, label, links: [{code, title}]}]
//   linkedFrom   [{relation, code, title}]
//   defines      the terms it defines: [{value, label, index, href}]
//   citations    where manuscripts cite it: [{label, title, mentions, href}]; null on a site without manuscripts,
//                and when it couldn't be fetched, which `citationsFailed` says
//   similar      addresses of searches for documents like it: {all, linked}; null on a site without search
//   graph        whether it has a graph
import { Fragment } from "react";
import { Backlinks, Body, Fields, Graph, Relations, Source, Title, Value, useEntry } from "mantle";

export function Header() {
  const { code, scheme, kind } = useEntry();
  return (
    <header className="doc-head">
      <p className="crumbs">
        {kind ? <a href={kind.href}>{kind.title}</a> : scheme} / <span className="code">{code}</span>
        <Fields in="header">{(f) => <Value of={f} data-field={f.name} title={f.name} />}</Fields>
        <Source />
      </p>
      <Title as="h1" />
    </header>
  );
}

export function Defines() {
  const { defines } = useEntry();
  if (!defines.length) return null;
  return (
    <p className="defines">Defines {defines.map((t, i) => (
      <Fragment key={t.href}>{i > 0 && ", "}<a href={t.href} data-term={t.value}>{t.label}</a> in {t.index}</Fragment>
    ))}.</p>
  );
}

export function Links() {
  const { relations, linkedFrom } = useEntry();
  return (
    <>
      <section data-links="relations">
        <h2>Relations ({relations.reduce((n, r) => n + r.links.length, 0)})</h2>
        {relations.length ? <Relations /> : <p className="none">No typed relations</p>}
      </section>
      <section data-links="in">
        <h2>Linked from ({linkedFrom.length})</h2>
        {linkedFrom.length ? <Backlinks /> : <p className="none">Nothing else links here</p>}
      </section>
    </>
  );
}

export function CitedIn() {
  const { citations, citationsFailed } = useEntry();
  if (citationsFailed) return <p className="none">Where manuscripts cite it could not be fetched; reloading may help.</p>;
  if (!citations) return null;
  return (
    <section data-cited="">
      <h2>Cited in ({citations.length})</h2>
      {citations.length ? <ul>{citations.map((c) => (
        <li key={c.href}><span className="rel">{c.label}</span><a href={c.href}>{c.title}</a>{c.mentions > 1 && <> <span className="muted">×{c.mentions}</span></>}</li>
      ))}</ul> : <p className="none">No manuscript cites it</p>}
    </section>
  );
}

export function Explore() {
  const { similar } = useEntry();
  if (!similar) return null;
  return (
    <section className="related">
      <h2>Explore</h2>
      <ul>
        <li><a href={similar.all}>Similar documents</a></li>
        <li><a href={similar.linked}>Similar among its links</a></li>
      </ul>
    </section>
  );
}

export default function Document() {
  return (
    <div className="doc">
      <article>
        <Header />
        <Defines />
        <Fields />
        <Body />
      </article>
      <aside>
        <Graph />
        <Links />
        <CitedIn />
        <Explore />
      </aside>
    </div>
  );
}
