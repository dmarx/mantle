// templates/terms.jsx
// A term index (#/terms/FIELD): a field's terms, what each means and how many documents carry it. To change it, copy
// this file into your repository and name the copy in views.yaml, `templates: {terms: PATH}`. It imports nothing, so
// the copy works as it is.
//
// It is given, as props:
//   title, field, blurb
//   n       how many documents carry the field
//   terms   [{value, label, blurb, n, href}]

export default function Terms({ title, field, blurb, n, terms }) {
  return (
    <>
      <h1>{title} <span className="code">{field}</span></h1>
      <p className="blurb">{blurb}</p>
      <p>{n} documents carry this field, under {terms.filter((t) => t.n).length} of its {terms.length} terms.</p>
      <table className="views">
        <thead><tr><th scope="col">Term</th><th scope="col">Documents</th><th scope="col">What it means</th></tr></thead>
        <tbody>{terms.map((t) => (
          <tr key={t.value} data-term={t.value}><td><a href={t.href}>{t.label}</a></td><td className="n">{t.n}</td><td>{t.blurb}</td></tr>
        ))}</tbody>
      </table>
    </>
  );
}
