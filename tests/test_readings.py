# tests/test_readings.py
"""A link is read from the document whose page lists it (luria ADR-174).

An edge is stated once, `LIT-002 extends LIT-001`, and every reader gets its
reverse by querying. On LIT-001's page the same edge reads "extended by
LIT-002": the converse the record declares, under that field's own label.
A relation with no declared converse has no name read backwards, so it is
listed as a plain back reference.
"""

from __future__ import annotations

import duckdb

from mantle.readings import create_links

RECORD = {"schemes": {
    "LIT": {"references": {
        "extends": {"label": "Extends", "schemes": ["LIT"], "converse": "extended_by"},
        "extended_by": {"label": "Extended by", "schemes": ["LIT"], "converse": "extends"},
        "compared_against": {"label": "", "schemes": ["LIT"], "converse": "compared_against"},
        "cites_case": {"label": "Cites", "schemes": ["CASE"], "converse": ""}}},
    "CASE": {"references": {}}}}


def _con(edges: list[tuple[str, str, str]]) -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute("CREATE TEMP TABLE docs (code TEXT, scheme TEXT, title TEXT)")
    con.executemany("INSERT INTO docs VALUES (?, ?, ?)", [
        ("LIT-001", "LIT", "One"), ("LIT-002", "LIT", "Two"), ("CASE-001", "CASE", "A case")])
    con.execute("CREATE TEMP TABLE edges (source TEXT, relation TEXT, target TEXT)")
    con.executemany("INSERT INTO edges VALUES (?, ?, ?)", edges)
    create_links(con, RECORD)
    return con


def _rows(con, doc: str) -> list[tuple]:
    return con.execute("SELECT dir, relation, reading, label, other FROM links WHERE doc = ? "
                       "ORDER BY dir DESC, reading, other", [doc]).fetchall()


def test_an_outbound_link_reads_as_its_own_field() -> None:
    con = _con([("LIT-002", "extends", "LIT-001")])
    assert _rows(con, "LIT-002") == [("out", "extends", "extends", "Extends", "LIT-001")]


def test_an_inbound_link_reads_as_the_declared_converse() -> None:
    con = _con([("LIT-002", "extends", "LIT-001")])
    assert _rows(con, "LIT-001") == [("in", "extends", "extended_by", "Extended by", "LIT-002")]


def test_a_symmetric_relation_reads_the_same_from_both_ends() -> None:
    """Stated on one document only, and labelled by its field name, which is
    what a reference with no label shows."""
    con = _con([("LIT-001", "compared_against", "LIT-002")])
    assert _rows(con, "LIT-002") == [
        ("in", "compared_against", "compared_against", "compared_against", "LIT-001")]


def test_a_relation_with_no_converse_has_no_reading_backwards() -> None:
    con = _con([("LIT-001", "cites_case", "CASE-001")])
    assert _rows(con, "CASE-001") == [("in", "cites_case", None, None, "LIT-001")]
    assert _rows(con, "LIT-001") == [("out", "cites_case", "cites_case", "Cites", "CASE-001")]


def test_an_edge_no_reference_declares_reads_as_its_relation() -> None:
    """A vocabulary field whose terms are documents is an edge with no
    reference behind it: it reads as itself outbound, and has no converse."""
    con = _con([("LIT-001", "tags", "CASE-001")])
    assert _rows(con, "LIT-001") == [("out", "tags", "tags", "tags", "CASE-001")]
    assert _rows(con, "CASE-001") == [("in", "tags", None, None, "LIT-001")]


def test_the_other_end_s_title_is_carried() -> None:
    con = _con([("LIT-002", "extends", "LIT-001")])
    assert con.execute("SELECT other_title FROM links WHERE doc = 'LIT-001'").fetchone() == ("Two",)
