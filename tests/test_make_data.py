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


def test_a_filter_value_carries_the_records_label_and_meaning_and_nothing_else() -> None:
    """How a value looks is views.yaml's `fields`, per view (ADR-016); a filter value carries only what the record says."""
    from mantle.make_data import filter_value
    declared = {"Active": {"value": "Active", "label": "Active", "blurb": "in force", "groups": ["citable"]}}
    assert filter_value("Active", 3, 0, declared) == {"value": "Active", "label": "Active", "blurb": "in force",
                                                      "n": 3, "offset": 0}
    assert filter_value("Stray", 1, 6, declared) == {"value": "Stray", "label": "Stray", "blurb": "", "n": 1, "offset": 6}
