// templates/term.jsx
// A term's page (#/terms/FIELD/TERM): what it means, then the entries carrying it, of every kind. To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {term: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/term" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// useTerm() gives:
//   label, value, blurb
//   index        the term index it is in: {title, field, href}
//   code         the entry that defines it; null when the record only declares it
//   definition   that entry, whose text <Body/> shows inside <Entry of={definition}>; null without one
//
// useList() gives the entries filed under it, as templates/list.jsx says: total, page, pages, previous, next, and
//   rows         [{code, title, scheme, kind, fields}]; <Field/> shows a row's `status` and its `summary`
import { Body, Entry, EntryLink, Field, Pager, useList, useTerm } from "mantle";

const Row = ({ code, kind, title }) => (
  <tr data-code={code}>
    <td className="code"><EntryLink code={code} /></td>
    <td>{kind}</td>
    <td>{title}</td>
    <td><Field name="status" /></td>
    <td><Field name="summary" /></td>
  </tr>
);

export default function Term() {
  const { label, value, blurb, index, code, definition } = useTerm();
  return (
    <>
      <h1>{label}{label.toLowerCase() !== value.toLowerCase() && <> <span className="code">{value}</span></>}</h1>
      <p>A term of <a href={index.href}>{index.title}</a>{code && <>, defined by <EntryLink code={code} /></>}.</p>
      {definition ? <Entry of={definition}><Body className="body definition" /></Entry> : blurb && <p className="blurb">{blurb}</p>}
      <h2>Filed under {label}</h2>
      <Pager />
      <table>
        <thead><tr>{["Code", "Kind", "Title", "Status", "Summary"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{useList().rows.map((row) => <Entry key={row.code} of={row}><Row {...row} /></Entry>)}</tbody>
      </table>
    </>
  );
}
