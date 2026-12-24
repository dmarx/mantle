# tests/test_hover.py
"""views.yaml's `hover`: the text a link to a document shows when the pointer
rests on it, a format over the document's fields, per scheme or site-wide."""

import json

import duckdb
import pyarrow.parquet as pq
import pytest

from mantle.hover import hover_text, resolve_hover, write_hovers

RECORD = {"schemes": {
    "ADR": {"fields": {"status": {}, "tags": {}}, "plain": {}},
    "CLAIM": {"fields": {"status": {}}, "plain": {"defeated_if": {}}},
}}
PRESENT = {"ADR": {"summary"}, "CLAIM": {"summary"}}


def test_no_hover_is_none_for_every_scheme() -> None:
    assert resolve_hover({}, RECORD, PRESENT) == {}
    assert resolve_hover({"hover": None}, RECORD, PRESENT) == {}


def test_a_site_wide_format_applies_to_every_scheme_and_a_scheme_may_give_its_own_or_none() -> None:
    spec = {"hover": "{title}", "schemes": {"CLAIM": {"hover": "{title} ({status})"}}}
    assert resolve_hover(spec, RECORD, PRESENT) == {"ADR": "{title}", "CLAIM": "{title} ({status})"}
    spec = {"hover": "{title}", "schemes": {"CLAIM": {"hover": None}}}
    assert resolve_hover(spec, RECORD, PRESENT) == {"ADR": "{title}"}
    assert resolve_hover({"schemes": {"ADR": {"hover": "{summary}"}}}, RECORD, PRESENT) == {"ADR": "{summary}"}


def test_a_field_no_scheme_has_is_refused_by_name() -> None:
    with pytest.raises(ValueError, match=r"hover.*`\{colour\}`.*ADR"):
        resolve_hover({"hover": "{colour}"}, RECORD, PRESENT)
    with pytest.raises(ValueError, match=r"schemes.CLAIM.hover.*`\{tags\}`"):
        resolve_hover({"schemes": {"CLAIM": {"hover": "{tags}"}}}, RECORD, PRESENT)
    with pytest.raises(ValueError, match="`hover` is a format"):
        resolve_hover({"hover": ["{title}"]}, RECORD, PRESENT)


def test_the_text_is_plain_one_line_and_lists_are_joined() -> None:
    row = {"code": "ADR-001", "title": "Use [ADR-002](ADR-002.md)\n  for *this*", "status": "Active",
           "frontmatter": json.dumps({"tags": ["a", "b"], "summary": None})}
    assert hover_text("{title} — {tags}{summary}", row) == "Use ADR-002 for *this* — a, b"
    assert hover_text("{title}", {"code": "X-1", "title": "", "frontmatter": "{}"}) == ""


def test_hovers_are_written_one_row_per_document_with_text(tmp_path) -> None:
    con = duckdb.connect()
    con.execute("CREATE TABLE docs (code TEXT, scheme TEXT, number INT, title TEXT, status TEXT, date TEXT, frontmatter TEXT)")
    con.execute("""INSERT INTO docs VALUES
        ('ADR-001', 'ADR', 1, 'First', 'Active', '2026-01-01', '{}'),
        ('CLAIM-001', 'CLAIM', 1, 'A claim', 'Active', NULL, '{}'),
        ('NOTE-001', 'NOTE', 1, 'A note', NULL, NULL, '{}')""")
    assert write_hovers(con, {"ADR": "{title}", "CLAIM": "{code}: {title}"}, tmp_path) is True
    rows = pq.read_table(tmp_path / "hovers.parquet").to_pylist()
    assert rows == [{"code": "ADR-001", "text": "First"}, {"code": "CLAIM-001", "text": "CLAIM-001: A claim"}]
    assert write_hovers(con, {}, tmp_path / "none") is False
