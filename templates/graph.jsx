// templates/graph.jsx
// A chain or an outline of the record's links (#/graph/NAME). To change it, copy this file into your repository and
// name the copy in views.yaml, `templates: {graph: PATH}`. It imports only "mantle", so the copy works as it is.
// To add to it rather than change it, import it from "mantle/pages/graph" and need no copy. The guide: https://dmarx.github.io/mantle/#/doc/DOC-002
//
// <Body/> is the view laid out. useGraphView() gives:
//   title
//   rows, ms, sql   the query it came from: how many rows, how long it took, and its text
import { Body, useGraphView } from "mantle";

export default function Graph() {
  const { rows, ms, sql } = useGraphView();
  return (
    <>
      <Body as="article" className="body graph" />
      <details className="how">
        <summary>{rows} rows from one query, run in your browser in {ms} ms — the SQL</summary>
        <pre>{sql}</pre>
      </details>
    </>
  );
}
