# tests/test_descriptions.py
"""The descriptions a page shows beside a field's or a relation's name."""
from pathlib import Path

from mantle.descriptions import field_descriptions, value_meanings
from mantle.record_meta import describe


def test_names_are_described_as_fields_or_as_relations() -> None:
    record = {"schemes": {
        "CLAIM": {"fields": {"role": {"blurb": "whose voice"}, "tags": {"blurb": ""}},
                  "plain": {"defeated_if": {"blurb": "what would\n  defeat it"}},
                  "references": {"rests_on": {"blurb": "what it needs"}, "uses": {}}},
        "LINE": {"fields": {"status": {"blurb": ""}}}}}
    assert field_descriptions(record) == {
        "CLAIM": {"fields": {"role": "whose voice", "defeated_if": "what would defeat it"},
                  "relations": {"rests_on": "what it needs"}}}


def test_this_record_describes_its_relations() -> None:
    assert "reviewed_by" in field_descriptions(describe(Path(__file__).resolve().parents[1]))["ADR"]["relations"]


def test_a_value_means_what_its_vocabulary_says_wherever_it_is_used() -> None:
    line = {"vocabulary": "lines", "values": [
        {"value": "a-line", "label": "A line", "blurb": "what it\nasks", "code": "LINE-001"},
        {"value": "bare", "label": "bare", "blurb": ""}]}
    own = {"vocabulary": "", "values": [{"value": "Open", "label": "open", "blurb": "not settled"}]}
    empty = {"vocabulary": "sizes", "values": [{"value": "big", "label": "big", "blurb": ""}]}
    record = {"schemes": {"CLAIM": {"fields": {"line": line, "state": own, "size": empty}},
                          "CASE": {"fields": {"line": line}}, "LINE": {}}}
    assert value_meanings(record) == {
        "fields": {"CLAIM": {"line": "lines", "state": "CLAIM.state"}, "CASE": {"line": "lines"}},
        "values": {"lines": {"a-line": {"text": "what it asks", "label": "A line", "code": "LINE-001"}},
                   "CLAIM.state": {"Open": {"text": "not settled"}}}}


def test_a_fact_is_named_by_its_declared_label_or_its_key_in_words() -> None:
    from mantle.descriptions import field_labels
    record = {"schemes": {
        "EXEC": {"fields": {"status": {"label": "Synthesis statuses"}, "line": {"label": "Line of Inquiry"}},
                 "plain": {"short_label": {"label": "Short label"}, "defeated_if": {}},
                 "references": {"summarizes": {"label": "Summarizes"}}}}}
    # A vocabulary field's label is its vocabulary's title, not the field's name: those read as the key in words.
    assert field_labels(record) == {"EXEC": {"status": "status", "line": "line", "short_label": "Short label",
                                             "defeated_if": "defeated if", "summarizes": "Summarizes"}}
