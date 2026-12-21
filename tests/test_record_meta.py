# tests/test_record_meta.py
"""record_meta.py describes a record's schemes as luria's loader reads them (mantle's own record is the fixture)."""

from pathlib import Path

from mantle.record_meta import describe

MANTLE = Path(__file__).resolve().parents[1]


def test_schemes_carry_title_blurb_and_vocabularies() -> None:
    meta = describe(MANTLE)
    adr = meta["schemes"]["ADR"]
    assert adr["title"] == "Decisions"
    assert adr["blurb"].startswith("A decision about how the project works")
    status = adr["fields"]["status"]
    assert status["many"] is False
    values = [v["value"] for v in status["values"]]
    assert "Active" in values and "Superseded" in values
    assert all(set(v) == {"value", "label", "blurb"} for v in status["values"])


def test_every_scheme_has_a_title_even_undeclared() -> None:
    meta = describe(MANTLE)
    assert all(s["title"] for s in meta["schemes"].values())


def test_defaults_are_text_as_the_export_writes_values() -> None:
    from mantle.record_meta import _default
    assert _default(50) == "50"
    assert _default(("a", "b")) == ["a", "b"]
    assert _default(None) is None


def test_references_chains_and_patterns_are_described() -> None:
    meta = describe(MANTLE)
    assert set(meta) == {"schemes", "chains", "patterns"}
    refs = [r for s in meta["schemes"].values() for r in s["references"].values()]
    assert refs and all(set(r) == {"label", "schemes", "converse"} for r in refs)


def test_a_vocabulary_field_names_its_vocabulary_and_says_what_it_is() -> None:
    meta = describe(MANTLE)
    status = meta["schemes"]["ADR"]["fields"]["status"]
    assert status["vocabulary"] and isinstance(status["blurb"], str)
