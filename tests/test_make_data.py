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


def test_a_filter_value_carries_its_tone_only_when_the_record_declares_one() -> None:
    from mantle.make_data import filter_value
    declared = {"Active": {"value": "Active", "label": "Active", "blurb": "in force", "tone": "active"},
                "record": {"value": "record", "label": "The record", "blurb": ""}}
    assert filter_value("Active", 3, 0, declared) == {"value": "Active", "label": "Active", "blurb": "in force",
                                                      "n": 3, "offset": 0, "tone": "active"}
    assert "tone" not in filter_value("record", 1, 3, declared)
    assert filter_value("Stray", 1, 4, declared) == {"value": "Stray", "label": "Stray", "blurb": "", "n": 1, "offset": 4}
