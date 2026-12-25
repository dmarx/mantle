# tests/test_graph_data.py
"""Which field values the graph files carry for the views that read them."""
from mantle.graph_data import fields_read


def meta(**pattern) -> dict:
    base = {"match": "(a:CLAIM)", "facet_by": ["status"], "output": "", "path": {"nodes": []}}
    return {"chains": {}, "patterns": {"p": {**base, **pattern}}}


def test_a_pattern_s_facets_are_read_without_a_luria_output():
    """luria 3.0 names no pattern page (luria ADR-171): an outline binding in
    views.yaml lays the pattern out, so its facets are read all the same."""
    assert fields_read(meta(facet_by=["status", "form", "role"])) == {"form", "role"}


def test_status_is_never_a_value_field():
    assert fields_read(meta(facet_by=["status"], output="docs/x.md")) == set()
