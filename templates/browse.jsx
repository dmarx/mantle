// templates/browse.jsx
// Browse (#/list): everything the site lists. To change it, copy this file into your repository and name the
// copy in views.yaml, `templates: {browse: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/browse" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// useBrowse() gives (each `href` the address of what it is beside):
//   docs         whether the site keeps its documentation apart from its record
//   kinds        a list per kind of document: [{name, scheme, title, blurb, n, href}]
//   graphs       views that follow links: [{name, title, scheme, kind, href}]; `kind` is chain or outline
//   pages        views.yaml's pages: [{name, title, list, href}], with `terms`, [{value, label, href}], for a page per term
//   terms        indexes of a field's terms: [{field, title, used, n, href}]; `used` counts terms, `n` documents
//   manuscripts  [{work, label, chapters, words, href}]
import { useBrowse } from "mantle";

const Row = ({ items }) => items.map((t, i) => <span key={t.value}>{i > 0 && ", "}<a href={t.href}>{t.label}</a></span>);

function Kinds() {
  const { kinds } = useBrowse();
  return (
    <ul className="kinds">
      {kinds.map((k) => (
        <li key={k.name} data-view={k.name} title={k.blurb} className={k.n ? undefined : "empty"}>
          <div className="head">
            <a className="title" href={k.href}>{k.title}</a>
            <span className="count" aria-label={`${k.n} documents`}>{k.n}</span>
          </div>
          <span className="scheme">{k.scheme}</span>
          <p className="about">{k.blurb}</p>
        </li>
      ))}
    </ul>
  );
}

function Graphs() {
  const { graphs } = useBrowse();
  return (
    <>
      <h2>Lines and outlines</h2>
      <p>Views that follow links: each is a query compiled from luria.yaml and run here, in your browser, when you open it.</p>
      <table className="views">
        <thead><tr><th scope="col">View</th><th scope="col">Shape</th></tr></thead>
        <tbody>{graphs.map((g) => (
          <tr key={g.name} data-graph={g.name}>
            <td><a href={g.href}>{g.title}</a></td>
            <td>{g.kind === "chain" ? `lines of ${g.scheme}` : "outline"}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

// A page per term is its title over its terms, as views.yaml's `list` says: a line each, or in a row.
function Composed() {
  const { pages } = useBrowse();
  return (
    <>
      <h2>Pages</h2>
      <p>Pages composed from the record's passages and queries, laid out when the site was built.</p>
      <ul className="pages">
        {pages.map((p) => (
          <li key={p.name} data-page={p.name}>
            {!p.terms ? <a href={p.href}>{p.title}</a>
              : p.list === "inline" ? <>{p.title}: <Row items={p.terms} /></>
                : <>{p.title} <span className="muted">{p.terms.length}</span>
                  <ul>{p.terms.map((t) => <li key={t.value}><a href={t.href}>{t.label}</a></li>)}</ul></>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Terms() {
  const { terms } = useBrowse();
  return (
    <>
      <h2>Terms</h2>
      <p>A page per value of a field, listing every document that carries it, whatever its kind.</p>
      <table className="views">
        <thead><tr>{["Index", "Field", "Terms", "Documents"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{terms.map((t) => (
          <tr key={t.field} data-terms={t.field}>
            <td><a href={t.href}>{t.title}</a></td>
            <td className="code">{t.field}</td><td className="n">{t.used}</td><td className="n">{t.n}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

function Manuscripts() {
  const { manuscripts } = useBrowse();
  return (
    <>
      <h2>Manuscripts</h2>
      <p>Works written from the record, chapter by chapter. A document's page says where they cite it.</p>
      <ul className="manuscripts">
        {manuscripts.map((w) => (
          <li key={w.work}>
            <a href={w.href}>{w.label}</a>{" "}
            <span className="muted">{w.chapters} chapter{w.chapters === 1 ? "" : "s"}, {w.words.toLocaleString()} words</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Browse() {
  const { docs, graphs, pages, terms, manuscripts } = useBrowse();
  return (
    <>
      <h1>{docs ? "Record" : "Browse"}</h1>
      <p className="blurb">Every kind of document in the record, as its configuration names it. Each list sorts and filters as views.yaml declares.</p>
      <Kinds />
      {graphs.length > 0 && <Graphs />}
      {pages.length > 0 && <Composed />}
      {terms.length > 0 && <Terms />}
      {manuscripts.length > 0 && <Manuscripts />}
    </>
  );
}
