# experiments/duckdb-views/tests/test_make_data.py
"""make_data.py: its shard hash agrees with the page's (tests/view.test.js reads the same vectors), and it builds a record with empty schemes."""

import json
from pathlib import Path

import duckdb

from make_data import family, fnv1a

VECTORS = json.loads((Path(__file__).parent / "fnv1a-vectors.json").read_text(encoding="utf-8"))


def test_fnv1a_matches_the_shared_vectors() -> None:
    for text, expected in VECTORS.items():
        assert fnv1a(text) == expected, text


def test_a_family_with_no_files_is_logged_not_refused() -> None:
    # A scheme the record declares but has filed nothing under yet (mantle's
    # RETRO, POSTMORTEM) has a view with no rows, so no shards.
    family(duckdb.connect(), "view.RETRO.by-number", [], 50, ["rank"])
