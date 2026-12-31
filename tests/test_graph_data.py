# tests/test_graph_data.py
"""Which field values the graph files carry for the views that read them."""
from pathlib import Path

import duckdb

from mantle.graph_data import create_cites, fields_read, write


def meta(**pattern) -> dict:
    base = {"match": "(a:CLAIM)", "facet_by": ["status"], "output": "", "path": {"nodes": []}}
    return {"chains": {}, "patterns": {"p": {**base, **pattern}}}


def test_a_pattern_s_facets_are_read_without_a_luria_output():
    """luria 3.0 names no pattern page (luria ADR-171): an outline binding in
    views.yaml lays the pattern out, so its facets are read all the same."""
    assert fields_read(meta(facet_by=["status", "form", "role"])) == {"form", "role"}


def test_status_is_never_a_value_field():
    assert fields_read(meta(facet_by=["status"], output="docs/x.md")) == set()


def record(copies: int = 1) -> duckdb.DuckDBPyConnection:
    """Three documents and what cites what, as an export has it, `docs` copied as make_data copies it."""
    con = duckdb.connect()
    con.execute("CREATE SCHEMA s")
    con.execute("CREATE TABLE s.documents (code TEXT, scheme TEXT, title TEXT, status TEXT, path TEXT)")
    con.execute("INSERT INTO s.documents SELECT 'ADR-00' || i, 'ADR', 't', 'Active', 'd/ADR-00' || i || '.md' FROM range(1, 4) r(i)")
    con.execute("CREATE TABLE s.citations (path TEXT, line INTEGER, code TEXT, resolves INTEGER, excused INTEGER)")
    con.execute("""INSERT INTO s.citations VALUES
        ('d/ADR-001.md', 3, 'ADR-002', 1, 0), ('d/ADR-001.md', 9, 'ADR-002', 1, 1),  -- one pair, cited twice
        ('d/ADR-003.md', 1, 'ADR-001', 1, 0),
        ('d/ADR-003.md', 1, 'ADR-003', 1, 0),   -- itself
        ('d/ADR-002.md', 4, 'ADR-999', 0, 0),   -- names no document
        ('src/x.py', 7, 'ADR-001', 1, 0)        -- from a file that is not one""")
    con.execute(f"""CREATE TABLE docs AS SELECT CASE WHEN k = 0 THEN code ELSE code || '~' || k END AS code,
        scheme, title, status, path FROM s.documents, range({copies}) t(k)""")
    create_cites(con)
    return con


def cites(con: duckdb.DuckDBPyConnection) -> list[tuple]:
    return con.execute("SELECT source, target FROM cites ORDER BY ALL").fetchall()


def test_cites_are_pairs_of_documents_once_each():
    assert cites(record()) == [("ADR-001", "ADR-002"), ("ADR-003", "ADR-001")]


def test_a_copy_of_the_record_cites_within_itself():
    assert cites(record(copies=2)) == [("ADR-001", "ADR-002"), ("ADR-001~1", "ADR-002~1"),
                                       ("ADR-003", "ADR-001"), ("ADR-003~1", "ADR-001~1")]


def test_the_cites_file_is_written_for_every_record(tmp_path: Path):
    """Whatever views.yaml asks for: a reader of the graph can't tell a file left out from a record citing nothing."""
    con = record()
    con.execute("CREATE TABLE edges (source TEXT, relation TEXT, target TEXT)")
    con.execute("CREATE TABLE vals (code TEXT, field TEXT, position INTEGER, value TEXT)")
    assert write(con, {"chains": {}, "patterns": {}}, tmp_path) == []
    rows = duckdb.sql(f"SELECT * FROM '{tmp_path / 'graph.cites.parquet'}'").fetchall()
    assert rows == [("ADR-001", "ADR-002"), ("ADR-003", "ADR-001")]
