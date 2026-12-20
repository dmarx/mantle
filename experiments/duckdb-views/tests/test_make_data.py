# experiments/duckdb-views/tests/test_make_data.py
"""make_data.py's shard hash agrees with the page's (tests/view.test.js reads the same vectors)."""

import json
from pathlib import Path

from make_data import fnv1a

VECTORS = json.loads((Path(__file__).parent / "fnv1a-vectors.json").read_text(encoding="utf-8"))


def test_fnv1a_matches_the_shared_vectors() -> None:
    for text, expected in VECTORS.items():
        assert fnv1a(text) == expected, text
