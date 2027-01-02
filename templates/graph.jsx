// templates/graph.jsx
// A chain or an outline of the record's links (#/graph/NAME). To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {graph: PATH}`. It imports nothing, so the copy works as it is.
//
// It is given, as props:
//   title
//   body            the view laid out, a node
//   rows, ms, sql   the query it came from: how many rows, how long it took, and its text

export default function Graph({ body, rows, ms, sql }) {
  return (
    <>
      {body}
      <details className="how">
        <summary>{rows} rows from one query, run in your browser in {ms} ms — the SQL</summary>
        <pre>{sql}</pre>
      </details>
    </>
  );
}
