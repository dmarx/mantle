# tests/test_terms.py
"""terms.py: views.yaml's `terms` resolve to term indexes over the record's vocabularies, and are written as
one ranked copy per field, a term's documents a rank range of it."""

import json

import duckdb
import pyarrow.parquet as pq
import pytest

from mantle.terms import TermIndex, resolve_terms, write_terms

TOPICS = {"label": "Topics", "vocabulary": "topics", "blurb": "What a document is about.", "many": True,
          "values": [{"value": "ethics", "label": "Ethics", "blurb": "right and wrong"},
                     {"value": "logic", "label": "Logic", "blurb": ""}]}
ADR_TAGS = {"label": "Decision tags", "vocabulary": "adr-tags", "blurb": "What a decision is about.", "many": True,
            "values": [{"value": "process", "label": "Process", "blurb": "how work is done", "code": "TAG-001"},
                       {"value": "ethics", "label": "Ethics (again)", "blurb": "a second meaning"}]}
META = {"schemes": {
    "CLAIM": {"title": "Claims", "blurb": "", "fields": {"tags": TOPICS}, "plain": {}},
    "ADR": {"title": "Decisions", "blurb": "", "fields": {"tags": ADR_TAGS}, "plain": {}},
    "LIT": {"title": "Works", "blurb": "", "fields": {"tags": TOPICS, "status": {
        "label": "Statuses", "vocabulary": "lit-statuses", "blurb": "", "many": False, "values": []}}, "plain": {}},
    "NOTE": {"title": "Notes", "blurb": "", "fields": {}, "plain": {}},
}}


def test_no_terms_is_no_indexes() -> None:
    assert resolve_terms({}, META) == []


def test_a_field_merges_its_vocabularies_in_record_order() -> None:
    [tags] = resolve_terms({"terms": ["tags"]}, META)
    assert isinstance(tags, TermIndex)
    assert tags.field == "tags"
    assert tags.title == "Topics / Decision tags"
    assert tags.blurb == "What a document is about. What a decision is about."
    # A value two vocabularies declare keeps its first meaning.
    assert [v["value"] for v in tags.values] == ["ethics", "logic", "process"]
    assert tags.values[0]["label"] == "Ethics"


@pytest.mark.parametrize("terms, message", [
    (["summary"], "`summary` is not a vocabulary field of any scheme"),
    (["status"], "`status` takes one value"),
    ("tags", "a list of field names"),
])
def test_refuses_by_name(terms, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_terms({"terms": terms}, META)


def _record(con: duckdb.DuckDBPyConnection) -> None:
    con.execute("""CREATE TEMP TABLE docs AS SELECT * FROM (VALUES
        ('CLAIM-2', 'CLAIM', 2, 'Second claim', 'Active'),
        ('CLAIM-1', 'CLAIM', 1, 'First claim', 'Active'),
        ('ADR-1', 'ADR', 1, 'A decision', 'Active'),
        ('NOTE-1', 'NOTE', 1, 'A note', 'Active'),
        ('LIT-1', 'LIT', 1, 'A work', 'Deferred')) t(code, scheme, number, title, status)""")
    con.execute("""CREATE TEMP TABLE vals AS SELECT * FROM (VALUES
        ('CLAIM-2', 'tags', 0, 'ethics'), ('CLAIM-2', 'tags', 1, 'logic'),
        ('CLAIM-1', 'tags', 0, 'ethics'), ('CLAIM-1', 'summary', 0, 'It is so.'),
        ('ADR-1', 'tags', 0, 'ethics'), ('ADR-1', 'tags', 1, 'process'),
        ('NOTE-1', 'tags', 0, 'gossip'),
        ('LIT-1', 'status', 0, 'Deferred')) t(code, field, position, value)""")


def test_written_as_one_copy_ranked_by_term_then_scheme_then_number(tmp_path) -> None:
    con = duckdb.connect()
    _record(con)
    [tags] = resolve_terms({"terms": ["tags"]}, META)
    entry = write_terms(con, tags, list(META["schemes"]), tmp_path, page_size=50, shard_rows=4)
    rows = pq.read_table([tmp_path / "terms.tags.0.parquet", tmp_path / "terms.tags.1.parquet"]).to_pylist()
    # A NOTE carries `tags` without declaring it: its documents are indexed, and its undeclared value
    # follows the declared ones, labelled by itself.
    assert [(r["rank"], r["value"], r["code"]) for r in rows] == [
        (0, "ethics", "CLAIM-1"), (1, "ethics", "CLAIM-2"), (2, "ethics", "ADR-1"),
        (3, "logic", "CLAIM-2"), (4, "process", "ADR-1"), (5, "gossip", "NOTE-1")]
    assert rows[0]["summary"] == "It is so." and rows[1]["summary"] is None
    assert json.loads(json.dumps(entry)) == entry
    assert entry["field"] == "tags" and entry["title"] == "Topics / Decision tags"
    assert entry["n"] == 4 and entry["rows"] == 6
    assert [(v["value"], v["label"], v["n"], v["offset"]) for v in entry["values"]] == [
        ("ethics", "Ethics", 3, 0), ("logic", "Logic", 1, 3), ("process", "Process", 1, 4),
        ("gossip", "gossip", 1, 5)]
    # A sourced vocabulary's term names the document that defines it (LU-ADR-156); a declared one doesn't.
    assert [v.get("code") for v in entry["values"]] == [None, None, "TAG-001", None]


def test_a_declared_term_no_document_carries_is_listed_with_none(tmp_path) -> None:
    con = duckdb.connect()
    _record(con)
    con.execute("DELETE FROM vals WHERE value = 'logic'")
    [tags] = resolve_terms({"terms": ["tags"]}, META)
    entry = write_terms(con, tags, list(META["schemes"]), tmp_path, page_size=50, shard_rows=100)
    logic = next(v for v in entry["values"] if v["value"] == "logic")
    assert (logic["n"], logic["offset"]) == (0, None)
