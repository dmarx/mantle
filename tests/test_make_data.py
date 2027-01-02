# tests/test_make_data.py
"""make_data.py: its shard hash agrees with the page's (tests/view.test.js reads the same vectors), and it builds a record with empty schemes."""

import json
import os
from pathlib import Path

import duckdb

from mantle.make_data import family, fnv1a

VECTORS = json.loads((Path(__file__).parent / "fnv1a-vectors.json").read_text(encoding="utf-8"))


def test_fnv1a_matches_the_shared_vectors() -> None:
    for text, expected in VECTORS.items():
        assert fnv1a(text) == expected, text


def test_a_family_with_no_files_is_logged_not_refused() -> None:
    # A scheme the record declares but has filed nothing under yet (mantle's
    # RETRO, POSTMORTEM) has a view with no rows, so no shards.
    family(duckdb.connect(), "view.RETRO.by-number", [], 50, ["rank"])


def test_a_filter_value_carries_the_records_label_and_meaning_and_nothing_else() -> None:
    """How a value looks is views.yaml's `fields`, per view (ADR-016); a filter value carries only what the record says."""
    from mantle.make_data import filter_value
    declared = {"Active": {"value": "Active", "label": "Active", "blurb": "in force", "groups": ["citable"]}}
    assert filter_value("Active", 3, 0, declared) == {"value": "Active", "label": "Active", "blurb": "in force",
                                                      "n": 3, "offset": 0}
    assert filter_value("Stray", 1, 6, declared) == {"value": "Stray", "label": "Stray", "blurb": "", "n": 1, "offset": 6}


def _export(tmp_path: Path, meta: dict[str, str]) -> duckdb.DuckDBPyConnection:
    import sqlite3
    db = tmp_path / "record.sqlite"
    with sqlite3.connect(db) as s:
        s.execute("CREATE TABLE meta (key TEXT, value TEXT)")
        s.executemany("INSERT INTO meta VALUES (?, ?)", meta.items())
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{db}' AS s (TYPE sqlite, READ_ONLY)")
    return con


def test_the_manifest_says_which_build_of_the_record_it_is(tmp_path: Path, monkeypatch) -> None:
    """What an answer read from the site is "as of": the commit the record was built at, and the export's own stamp."""
    import subprocess
    from mantle import make_data
    from mantle.make_data import build_stamp
    monkeypatch.setattr(make_data, "commit", lambda: "f" * 40)  # the mantle that built it (test_version.py)
    con = _export(tmp_path, {"luria": "2.3.0", "exported_at": "2026-12-23T18:05:00+00:00", "root": "/home/runner/x"})
    record = tmp_path / "record"
    record.mkdir()
    # A record that is not a git checkout has no commit; the stamp says what it has, and leaves out the
    # export's root, a path on the machine that built it.
    assert build_stamp(con, record) == {"exported": "2026-12-23T18:05:00+00:00", "luria": "2.3.0", "mantle": "f" * 40}
    assert build_stamp(con) == {"exported": "2026-12-23T18:05:00+00:00", "luria": "2.3.0", "mantle": "f" * 40}
    git = ["git", "-C", str(record), "-c", "user.name=t", "-c", "user.email=t@example.invalid"]
    subprocess.run([*git, "init", "-q"], check=True)
    subprocess.run([*git, "commit", "-q", "--allow-empty", "-m", "x", "--date", "2026-12-23T06:40:14+00:00"],
                   check=True, env={**os.environ, "GIT_COMMITTER_DATE": "2026-12-23T06:40:14+00:00"})
    head = subprocess.run([*git, "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    assert build_stamp(con, record) == {"commit": head, "committed": "2026-12-23T06:40:14+00:00",
                                        "exported": "2026-12-23T18:05:00+00:00", "luria": "2.3.0", "mantle": "f" * 40}


def test_a_bound_journal_s_entries_are_written_with_their_tags_and_no_other(tmp_path: Path) -> None:
    """The entries of a journal a `journal-book` binding names, and only those: an unbound journal's bodies
    stay out of the site's data. Tags keep the order the entry writes them in."""
    from mantle.make_data import write_journals
    con = duckdb.connect()
    con.execute("CREATE SCHEMA s")
    con.execute("CREATE TABLE s.journal_entries (journal TEXT, created TEXT, title TEXT, path TEXT, body TEXT)")
    con.execute("CREATE TABLE s.journal_tags (journal TEXT, created TEXT, tag TEXT)")
    con.execute("""INSERT INTO s.journal_entries VALUES ('devlog', '2026-12-05T12:00:00', 'A', 'record/devlog.d/a.md', 'x'),
        ('curation', '2026-12-05T12:00:00', 'B', 'record/curation.d/b.md', 'y')""")
    con.execute("INSERT INTO s.journal_tags VALUES ('devlog', '2026-12-05T12:00:00', 'b'), ('devlog', '2026-12-05T12:00:00', 'a')")
    publication = {"files": [{"layout": "journal-book", "journal": {"name": "devlog"}}, {"layout": "composition"}]}
    assert write_journals(con, publication, tmp_path) == ["journal.entries.parquet"]
    rows = duckdb.sql(f"SELECT * FROM '{tmp_path / 'journal.entries.parquet'}'").fetchall()
    assert rows == [("devlog", "2026-12-05T12:00:00", "A", "record/devlog.d/a.md", "x", ["b", "a"])]  # as written
    assert write_journals(con, {"files": []}, tmp_path / "none") == []


def test_a_publication_s_sql_reads_every_field_s_values(tmp_path: Path) -> None:
    """`values.parquet`: every field, where the page's own file has only those its graph views read, so that a query
    of any other (documents by tag) doesn't come back empty. Written only for a publication that runs SQL."""
    from mantle.make_data import write_values
    con = duckdb.connect()
    con.execute("CREATE TABLE vals AS SELECT * FROM (VALUES ('ADR-1', 'tags', 1, 'b'), ('ADR-1', 'tags', 0, 'a'), ('ADR-1', 'status', 0, 'Active')) t(code, field, position, value)")
    assert write_values(con, {"tables": {}}, tmp_path) == ["values.parquet"]
    assert duckdb.sql(f"SELECT * FROM '{tmp_path / 'values.parquet'}'").fetchall() == [
        ("ADR-1", "status", 0, "Active"), ("ADR-1", "tags", 0, "a"), ("ADR-1", "tags", 1, "b")]
    assert write_values(con, {"files": []}, tmp_path / "none") == []


def test_a_publication_s_sql_reads_the_export_s_citations(tmp_path: Path) -> None:
    """`citations.parquet`: every citation site the export counts, for a query that counts a document's citations
    (luria's pending-decisions report, LU-ADR-171). Written only for a publication that runs SQL."""
    from mantle.make_data import write_citations
    con = duckdb.connect()
    con.execute("CREATE SCHEMA s")
    con.execute("CREATE TABLE s.citations (path TEXT, line INTEGER, code TEXT, resolves INTEGER, excused INTEGER)")
    con.execute("INSERT INTO s.citations VALUES ('b.py', 3, 'ADR-1', 1, 0), ('a.md', 9, 'ADR-1', 1, 1), ('a.md', 2, 'ADR-9', 0, 0)")
    assert write_citations(con, {"tables": {"held": "SELECT 1"}}, tmp_path) == ["citations.parquet"]
    rows = duckdb.sql(f"SELECT * FROM '{tmp_path / 'citations.parquet'}'").fetchall()
    assert rows == [("a.md", 2, "ADR-9", 0, 0), ("a.md", 9, "ADR-1", 1, 1), ("b.py", 3, "ADR-1", 1, 0)]
    assert write_citations(con, {"files": []}, tmp_path / "none") == []


def test_the_site_title_is_the_record_s_unless_views_yaml_names_one() -> None:
    from mantle.make_data import site_of
    record = {"site": {"title": "luria"}}
    assert site_of(record, {}) == {"title": "luria"}
    assert site_of(record, {"title": "Luria"}) == {"title": "Luria"}
    assert site_of({}, {}) == {}


def test_a_record_description_binding_carries_the_facts_luria_exported() -> None:
    """The `record` row of the export's `descriptions`, worked out by luria, onto the binding that lays it
    out (luria ADR-180, item 4). An export with no such table is refused by name: the page would
    otherwise be written from nothing."""
    import pytest
    from mantle.make_data import attach_descriptions
    con = duckdb.connect()
    con.execute("CREATE SCHEMA s")
    publication = {"files": [{"name": "record", "layout": "record-description", "output": "docs/record.md"}]}
    with pytest.raises(ValueError, match="files.record: this export has no `descriptions` table"):
        attach_descriptions(con, publication)
    attach_descriptions(con, {"files": [{"layout": "composition"}]})  # nothing bound, nothing asked
    con.execute("CREATE TABLE s.descriptions (name TEXT, facts TEXT)")
    con.execute("""INSERT INTO s.descriptions VALUES ('record', '{"schemes": [["a"]]}')""")
    attach_descriptions(con, publication)
    assert publication["files"][0]["facts"] == {"schemes": [["a"]]}


def test_a_configuration_reference_is_refused_from_an_export_that_does_not_carry_one() -> None:
    """luria exports the reference's facts only from its own tree, where its schema is."""
    import pytest
    from mantle.make_data import attach_descriptions
    con = duckdb.connect()
    con.execute("CREATE SCHEMA s")
    con.execute("CREATE TABLE s.descriptions (name TEXT, facts TEXT)")
    con.execute("""INSERT INTO s.descriptions VALUES ('record', '{}')""")
    publication = {"files": [{"name": "cfg", "layout": "configuration-reference", "output": "docs/c.md"}]}
    with pytest.raises(ValueError, match="no `configuration` description.*only from its own tree"):
        attach_descriptions(con, publication)
    con.execute("""INSERT INTO s.descriptions VALUES ('configuration', '{"sections": []}')""")
    attach_descriptions(con, publication)
    assert publication["files"][0]["facts"] == {"sections": []}
