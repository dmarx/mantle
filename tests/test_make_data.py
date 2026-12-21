# tests/test_make_data.py
"""make_data.py: its shard hash agrees with the page's (tests/view.test.js reads the same vectors), and it builds a record with empty schemes."""

import json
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


def test_a_filter_value_takes_the_tone_views_yaml_gives_its_group() -> None:
    """views.yaml maps the record's status groups to tones; a value in no mapped group has none."""
    from mantle.make_data import filter_value
    declared = {"Active": {"value": "Active", "label": "Active", "blurb": "in force", "groups": ["citable"]},
                "Draft": {"value": "Draft", "label": "Draft", "blurb": "", "groups": ["undecided"]},
                "Gone": {"value": "Gone", "label": "Gone", "blurb": "", "groups": []},
                "record": {"value": "record", "label": "The record", "blurb": ""}}
    tones = {"active": "citable", "pending": "undecided"}
    assert filter_value("Active", 3, 0, declared, tones) == {"value": "Active", "label": "Active", "blurb": "in force",
                                                             "n": 3, "offset": 0, "tone": "active"}
    assert filter_value("Draft", 1, 3, declared, tones)["tone"] == "pending"
    assert filter_value("Gone", 1, 4, declared, tones)["tone"] == "other"  # grouped, but in no toned group
    assert "tone" not in filter_value("record", 1, 5, declared, tones)  # a field with no groups
    assert "tone" not in filter_value("Active", 3, 0, declared, {})  # a record that maps no tones
    assert filter_value("Stray", 1, 6, declared, tones) == {"value": "Stray", "label": "Stray", "blurb": "", "n": 1, "offset": 6}


def test_tones_are_refused_by_name_when_views_yaml_names_what_the_record_lacks() -> None:
    import pytest
    from mantle.make_data import tones_of
    record = {"schemes": {"ADR": {"fields": {"status": {"values": [
        {"value": "Active", "groups": ["citable"]}, {"value": "Proposed", "groups": ["undecided"]}]}}}}}
    assert tones_of({"tones": {"active": "citable", "pending": "undecided"}}, record) == {"active": "citable", "pending": "undecided"}
    assert tones_of({}, record) == {}
    with pytest.raises(ValueError, match="`in-force`.*no status group"):
        tones_of({"tones": {"active": "in-force"}}, record)
    with pytest.raises(ValueError, match="tone `green`"):
        tones_of({"tones": {"green": "citable"}}, record)
