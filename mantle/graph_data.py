# mantle/graph_data.py
"""The graph views' data and manifest entries (ADR-010, graph_sql.py).

Three small Parquet files hold everything a graph view's SQL reads, and a
page fetches them whole, once, when it first opens a graph view:

- `graph.nodes.parquet`: every document's code, scheme, title, status and
  path (the path is what a committed page links to; the site routes by code);
- `graph.edges.parquet`: every edge as the record states it — the converse
  reading is the query's (`held`), not a second copy here;
- `graph.vals.parquet`: the values of the fields the views read — facets,
  invariants, and a pattern's property maps — and no others.

A fourth is for the graph of what a chapter or a page cites (neighbourhood.py)
and for readers outside the site, such as strata-g drawing the whole record.
No graph view loads it:

- `graph.cites.parquet`: which document cites which, one row a pair, as
  luria's scan counts citations: anywhere in the source file, a frontmatter
  field included. A pair an edge also joins is in both files. A citation from
  a file that is not a document, or of a code that names none, is not here;
  `citations.parquet` (make_data.py) has every site, where a publication
  runs SQL.

Each view's manifest entry carries its SQL, so the page runs what was
compiled here and decides nothing about the record itself.
"""

from __future__ import annotations

from pathlib import Path

import duckdb
import pyarrow.parquet as pq
from loguru import logger

from mantle import graph_sql
from mantle.views import literal


def fields_read(meta: dict) -> set[str]:
    """Every field a graph view reads from `vals`."""
    out = {f for c in meta["chains"].values() for f in [*c["facet_by"], c["invariant"]] if f}
    for p in meta["patterns"].values():
        # Read whether or not luria names a page for it: from luria 3.0 an outline binding does (ADR-171).
        out |= set(p["facet_by"])
        for path in [p.get("path"), *p.get("negations", [])]:
            out |= {k for n in (path or {}).get("nodes", []) for k, _ in n["props"]}
    return out - {"status"}


def create_cites(con: duckdb.DuckDBPyConnection) -> None:
    """The `cites` table: the export's citation sites as pairs of documents, joined within a copy (`--copies`)."""
    con.execute("""CREATE OR REPLACE TEMP TABLE cites AS
        SELECT DISTINCT d.code AS source, t.code AS target
        FROM s.citations c
        JOIN docs d ON d.path = c.path
        JOIN s.documents o ON o.path = c.path
        JOIN docs t ON t.code = c.code || substr(d.code, length(o.code) + 1)
        WHERE d.code <> t.code""")


def write(con: duckdb.DuckDBPyConnection, meta: dict, target: Path) -> list[dict]:
    """Write the four files from the `docs`, `edges`, `vals` and `cites` tables and return the manifest entries."""
    wanted = ", ".join(literal(f) for f in sorted(fields_read(meta))) or "NULL"
    files = {"nodes": "SELECT code, scheme, title, status, path FROM docs ORDER BY code",
             "edges": "SELECT source, relation, target FROM edges ORDER BY relation, source, target",
             "vals": f"SELECT code, field, position, value FROM vals WHERE field IN ({wanted}) ORDER BY field, code",
             "cites": "SELECT source, target FROM cites ORDER BY source, target"}
    for name, query in files.items():
        path = target / f"graph.{name}.parquet"
        pq.write_table(con.sql(query).to_arrow_table(), path, compression="zstd")
        logger.info(f"{path.name}: {path.stat().st_size:,} bytes")
    # Fail the build, not the page: every view's SQL runs once here, over the files the page will read.
    check = duckdb.connect()
    for name in files:
        check.execute(f"CREATE VIEW {name} AS SELECT * FROM '{target / f'graph.{name}.parquet'}'")
    entries = graph_sql.views(meta)
    for view in entries:
        n = len(check.execute(view["sql"]).fetchall())
        logger.info(f"graph view {view['name']} ({view['kind']}): {n} rows")
    return entries
