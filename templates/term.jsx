// templates/term.jsx
// A term's page (#/terms/FIELD/TERM): what it means, then the documents carrying it, of every kind. To change it,
// copy this file into your repository and name the copy in views.yaml, `templates: {term: PATH}`. It imports only
// "mantle", so the copy works as it is.
//
// It is given, as props (a node is what mantle has drawn, to place: `{definition}`):
//   label, value, blurb
//   index        the term index it is in: {title, field, href}
//   code         the document that defines it; null when the record only declares it
//   definition   that document's text, a node; null without one
//   total, page, pages, previous, next   how many documents, and the addresses of the pages either side, or null
//   rows         [{code, scheme, kind, title, status: [{value, href}], summary}]; `summary` is a node, or null
import { Doc } from "mantle";

export default function Term({ label, value, blurb, index, code, definition, total, page, pages, previous, next, rows }) {
  return (
    <>
      <h1>{label}{label.toLowerCase() !== value.toLowerCase() && <> <span className="code">{value}</span></>}</h1>
      <p>A term of <a href={index.href}>{index.title}</a>{code && <>, defined by <Doc code={code} /></>}.</p>
      {definition ?? (blurb && <p className="blurb">{blurb}</p>)}
      <h2>Filed under {label}</h2>
      <nav id="pages" aria-label="Pages">
        {previous && <a href={previous} rel="prev">Previous</a>}
        <span role="status">{total ? ` Page ${page} of ${pages} · ${total} documents ` : " No documents "}</span>
        {next && <a href={next} rel="next">Next</a>}
      </nav>
      <table>
        <thead><tr>{["Code", "Kind", "Title", "Status", "Summary"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.code} data-code={r.code}>
            <td className="code"><Doc code={r.code} /></td>
            <td>{r.kind}</td>
            <td>{r.title}</td>
            <td>{r.status.map((s) => (s.href ? <a key={s.value} href={s.href}>{s.value}</a> : s.value))}</td>
            <td>{r.summary}</td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}
