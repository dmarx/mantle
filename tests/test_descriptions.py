# tests/test_descriptions.py
"""The descriptions a page shows beside a field's or a relation's name."""
from pathlib import Path

from mantle.descriptions import field_descriptions
from mantle.record_meta import describe


def test_fields_plain_fields_and_relations_are_one_table() -> None:
    record = {"schemes": {
        "CLAIM": {"fields": {"role": {"blurb": "whose voice"}, "tags": {"blurb": ""}},
                  "plain": {"defeated_if": {"blurb": "what would\n  defeat it"}},
                  "references": {"rests_on": {"blurb": "what it needs"}, "uses": {}}},
        "LINE": {"fields": {"status": {"blurb": ""}}}}}
    assert field_descriptions(record) == {
        "CLAIM": {"role": "whose voice", "defeated_if": "what would defeat it", "rests_on": "what it needs"}}


def test_this_record_describes_its_relations() -> None:
    assert "reviewed_by" in field_descriptions(describe(Path(__file__).resolve().parents[1]))["ADR"]
