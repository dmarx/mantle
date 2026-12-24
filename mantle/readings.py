# mantle/readings.py
"""Every link from both of its ends, each read from the document that lists
it (luria ADR-174).

The record states an edge once, on the document its author wrote it in. Its
reverse is a query, and this is that query for a document page: every edge
appears twice in `links`, once `out` from its source and once `in` at its
target. Each row says how the edge reads on that page:

- `out`: as its own field, under the field's label;
- `in`: as the converse the source's reference declares, under the label
  the converse field carries on this document's scheme. `extends` on the
  source reads "Extended by" here. A symmetric relation is its own converse,
  so it reads the same from both ends.

A relation with no declared converse has no name read backwards, so its
`in` row has no reading: the page lists it as a plain back reference. The
labels and converses come from `record-meta.json`, which is luria's config
as mantle reads it. Nothing here re-derives a relation.
"""

from __future__ import annotations

import duckdb
import pyarrow as pa


def readings(record: dict) -> pa.Table:
    """One row per declared reference: (scheme, field, converse, label)."""
    rows = [(scheme, field, ref.get("converse") or None, ref.get("label") or None)
            for scheme, spec in record["schemes"].items()
            for field, ref in (spec.get("references") or {}).items()]
    return pa.table({k: [r[i] for r in rows] for i, k in
                     enumerate(("scheme", "field", "converse", "label"))},
                    schema=pa.schema([(k, pa.string()) for k in ("scheme", "field", "converse", "label")]))


def create_links(con: duckdb.DuckDBPyConnection, record: dict) -> None:
    """`links`, from the temp tables `docs` and `edges` already in `con`:
    (doc, dir, relation, reading, label, other, other_title)."""
    con.register("readings", readings(record))
    con.execute("""CREATE TEMP TABLE links AS
        SELECT e.source AS doc, 'out' AS dir, e.relation, e.relation AS reading,
               coalesce(r.label, e.relation) AS label, e.target AS other, o.title AS other_title
        FROM edges e
        LEFT JOIN docs d ON d.code = e.source
        LEFT JOIN readings r ON r.scheme = d.scheme AND r.field = e.relation
        LEFT JOIN docs o ON o.code = e.target
        UNION ALL
        SELECT e.target, 'in', e.relation, f.converse,
               CASE WHEN f.converse IS NULL THEN NULL ELSE coalesce(b.label, f.converse) END,
               e.source, o.title
        FROM edges e
        LEFT JOIN docs o ON o.code = e.source
        LEFT JOIN docs t ON t.code = e.target
        LEFT JOIN readings f ON f.scheme = o.scheme AND f.field = e.relation
        LEFT JOIN readings b ON b.scheme = t.scheme AND b.field = f.converse""")
    con.unregister("readings")
