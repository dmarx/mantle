// templates/document.jsx
// A document's page (#/doc/CODE). To change it, copy this file into your repository and name the copy in
// views.yaml, `templates: {document: PATH}`. It imports only "mantle" and React, so the copy works as it is.
//
// useDocument() gives:
//   code, title, scheme
//   kind         the list of its kind: {title, href}; null when the site has none
//   source       its file in the repository: {href, label, path}; null when that is shown nowhere
//   header, facts   its fields, as views.yaml's `document` places them: [{name, label, value}]
//   relations    its links under how each reads from here: [{reading, label, links: [{code, title}]}]
//   linkedFrom   the links to it that have no name read from here: [{relation, code, title}]
//   defines      the terms it defines: [{value, label, index, href}]
//   citations    where manuscripts cite it: [{label, title, mentions, href}]; null on a site without manuscripts,
//                and when it couldn't be fetched, which `citationsFailed` says
//   similar      addresses of searches for documents like it: {all, linked}; null on a site without search
//   graph        whether it has a graph
// and these mantle fills in: <Title/>, <Body/>, <Value of={field}/>, <Name of={field or relation}/>, <Graph/>.
// Each takes the attributes of its element, and Value and Name the element to be, `as`.
import { Fragment } from "react";
import { Body, Doc, Graph, Name, Title, Value, useDocument } from "mantle";

const Entry = ({ code, title }) => <><Doc code={code} />{title && <> <span className="doc-title">{title}</span></>}</>;

function Header() {
  const { code, scheme, kind, source, header } = useDocument();
  return (
    <header className="doc-head">
      <p className="crumbs">
        {kind ? <a href={kind.href}>{kind.title}</a> : scheme} / <span className="code">{code}</span>
        {header.map((f) => <Value key={f.name} of={f} data-field={f.name} title={f.name} />)}
        {source && <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path}>Source on {source.label}</a>}
      </p>
      <Title />
    </header>
  );
}

function Defines() {
  const { defines } = useDocument();
  if (!defines.length) return null;
  return (
    <p className="defines">Defines {defines.map((t, i) => (
      <Fragment key={t.href}>{i > 0 && ", "}<a href={t.href} data-term={t.value}>{t.label}</a> in {t.index}</Fragment>
    ))}.</p>
  );
}

function Facts() {
  const { facts } = useDocument();
  if (!facts.length) return null;
  return <dl className="facts">{facts.map((f) => [<Name key={f.name} of={f} as="dt" />, <Value key={`${f.name}=`} of={f} as="dd" />])}</dl>;
}

function Relations() {
  const { relations } = useDocument();
  return (
    <section data-links="relations">
      <h2>Relations ({relations.reduce((n, g) => n + g.links.length, 0)})</h2>
      {!relations.length && <p className="none">No typed relations</p>}
      {relations.map((g) => [
        <Name key={g.reading} of={g} as="h3" data-reading={g.reading} />,
        <ul key={`${g.reading}:`}>{g.links.map((l, i) => <li key={i}><Entry {...l} /></li>)}</ul>,
      ])}
    </section>
  );
}

function LinkedFrom() {
  const { linkedFrom } = useDocument();
  return (
    <section data-links="in">
      <h2>Linked from ({linkedFrom.length})</h2>
      {linkedFrom.length ? <ul>{linkedFrom.map((l, i) => <li key={i}><span className="rel">{l.relation}</span><Entry {...l} /></li>)}</ul>
        : <p className="none">Nothing else links here</p>}
    </section>
  );
}

function CitedIn() {
  const { citations, citationsFailed } = useDocument();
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

function Explore() {
  const { similar } = useDocument();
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
        <Facts />
        <Body />
      </article>
      <aside>
        <Graph />
        <Relations />
        <LinkedFrom />
        <CitedIn />
        <Explore />
      </aside>
    </div>
  );
}
