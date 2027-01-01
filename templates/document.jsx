// templates/document.jsx
// A document's page (#/doc/CODE). To change it, copy this file into your repository and name the copy in
// views.yaml, `templates: {document: PATH}`. It imports only "mantle" and React, so the copy works as it is.
//
// It is given, as props (a node is what mantle has drawn, to place: `{body}`):
//   code, name, scheme
//   title, body, graph   nodes; `graph` is null when it has none, or it can't be drawn
//   kind         the list of its kind: {title, href}; null when the site has none
//   source       its file in the repository: {href, label, path}; null when that is shown nowhere
//   header, facts   its fields, as views.yaml's `document` places them: [{name, label, value, raw}]; `label` and `value` are nodes
//   relations    its links under how each reads from here: [{reading, label, links: [{code, title}]}]; `label` is a node
//   linkedFrom   the links to it that have no name read from here: [{relation, code, title}]
//   defines      the terms it defines: [{value, label, index, href}]
//   citations    where manuscripts cite it: [{label, title, mentions, href}]; null on a site without manuscripts,
//                and when it couldn't be fetched, which `citationsFailed` says
//   similar      addresses of searches for documents like it: {all, linked}; null on a site without search
import { Fragment } from "react";
import { Doc } from "mantle";

const Entry = ({ code, title }) => <><Doc code={code} />{title && <> <span className="doc-title">{title}</span></>}</>;

function Header({ title, code, scheme, kind, source, header }) {
  return (
    <header className="doc-head">
      <p className="crumbs">
        {kind ? <a href={kind.href}>{kind.title}</a> : scheme} / <span className="code">{code}</span>
        {header.map((f) => <span key={f.name} data-field={f.name} title={f.name}>{f.value}</span>)}
        {source && <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path}>Source on {source.label}</a>}
      </p>
      <h1>{title}</h1>
    </header>
  );
}

function Defines({ defines }) {
  if (!defines.length) return null;
  return (
    <p className="defines">Defines {defines.map((t, i) => (
      <Fragment key={t.href}>{i > 0 && ", "}<a href={t.href} data-term={t.value}>{t.label}</a> in {t.index}</Fragment>
    ))}.</p>
  );
}

function Facts({ facts }) {
  if (!facts.length) return null;
  return <dl className="facts">{facts.map((f) => [<dt key={f.name}>{f.label}</dt>, <dd key={`${f.name}=`}>{f.value}</dd>])}</dl>;
}

function Relations({ relations }) {
  return (
    <section data-links="relations">
      <h2>Relations ({relations.reduce((n, g) => n + g.links.length, 0)})</h2>
      {!relations.length && <p className="none">No typed relations</p>}
      {relations.map((g) => [
        <h3 key={g.reading} data-reading={g.reading}>{g.label}</h3>,
        <ul key={`${g.reading}:`}>{g.links.map((l, i) => <li key={i}><Entry {...l} /></li>)}</ul>,
      ])}
    </section>
  );
}

function LinkedFrom({ linkedFrom }) {
  return (
    <section data-links="in">
      <h2>Linked from ({linkedFrom.length})</h2>
      {linkedFrom.length ? <ul>{linkedFrom.map((l, i) => <li key={i}><span className="rel">{l.relation}</span><Entry {...l} /></li>)}</ul>
        : <p className="none">Nothing else links here</p>}
    </section>
  );
}

function CitedIn({ citations, citationsFailed }) {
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

function Explore({ similar }) {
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

export default function Document(doc) {
  return (
    <div className="doc">
      <article>
        <Header {...doc} />
        <Defines {...doc} />
        <Facts {...doc} />
        {doc.body}
      </article>
      <aside>
        {doc.graph}
        <Relations {...doc} />
        <LinkedFrom {...doc} />
        <CitedIn {...doc} />
        <Explore {...doc} />
      </aside>
    </div>
  );
}
