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
    assert status["closed"] is True and adr["fields"]["tags"]["closed"] is False  # adr-tags is open
    values = [v["value"] for v in status["values"]]
    assert "Active" in values and "Superseded" in values
    assert all(set(v) == {"value", "label", "blurb", "groups"} for v in status["values"])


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
    assert set(meta) == {"site", "schemes", "chains", "patterns"}
    refs = [r for s in meta["schemes"].values() for r in s["references"].values()]
    assert refs and all(set(r) == {"label", "schemes", "converse"} for r in refs)


def test_status_values_carry_the_groups_the_record_declares_them_in() -> None:
    """luria gives no status word a meaning (LU-ADR-167); the record groups them, and mantle reports the groups."""
    meta = describe(MANTLE)
    groups = {v["value"]: v["groups"] for v in meta["schemes"]["ADR"]["fields"]["status"]["values"]}
    assert groups == {"Active": ["citable"], "Proposed": ["undecided"], "Deferred": ["undecided"],
                      "Superseded": [], "Rejected": []}
    retro = {v["value"]: v["groups"] for v in meta["schemes"]["RETRO"]["fields"]["status"]["values"]}
    assert retro == {"Draft": ["undecided"], "Accepted": ["citable"], "Superseded": []}


def test_a_field_with_no_groups_carries_none() -> None:
    tags = describe(MANTLE)["schemes"]["ADR"]["fields"]["tags"]["values"]
    assert tags and all("groups" not in v for v in tags)


def test_the_site_title_is_the_records_own() -> None:
    assert describe(MANTLE)["site"] == {"title": "mantle"}
