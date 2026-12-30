# tests/test_search_filters.py
"""What search results can be filtered by: the names views.yaml gives (search_fields.py), and each one's values (search/filters.py)."""
import pytest

from mantle.search.filters import filter_of
from mantle.search_fields import resolve_filters

SCHEMES = {
    "LIT": {"title": "Literature", "plain": {"year": {"label": "Year"}}, "fields": {"status": {"label": "Status", "values": [
        {"value": "Active", "label": "Worth reading"}, {"value": "Proposed", "label": "Offered"}, {"value": "Rejected", "label": "Attic"}]}}},
    "ADR": {"title": "Decisions", "plain": {}, "fields": {"status": {"label": "Status", "default": "Proposed", "values": [
        {"value": "Active", "label": "In force"}, {"value": "Proposed", "label": "Offered"}]}}},
}
META = {"schemes": SCHEMES}
DOCS = [("ADR-1", "ADR"), ("ADR-2", "ADR"), ("LIT-1", "LIT")]


def test_the_kind_is_the_filter_unless_others_are_named() -> None:
    assert resolve_filters({}, META, set()) == ["scheme"]
    assert resolve_filters({"search": {"fields": []}}, META, set()) == ["scheme"]
    assert resolve_filters({"search": {"filters": []}}, META, set()) == []
    assert resolve_filters({"search": {"filters": ["status", "scheme", "topic"]}}, META, {"topic"}) == ["status", "scheme", "topic"]


@pytest.mark.parametrize("filters, message", [
    (["statsu"], "search filter `statsu` is neither"), (["status", "status"], "named twice"), ("status", "must be a list"),
    (["page"], "can't name `page`"), (["title"], "can't name `title`"),
])
def test_refused_by_name(filters, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_filters({"search": {"filters": filters}}, META, set())


def test_a_kind_is_called_what_its_list_is() -> None:
    entry, held = filter_of("scheme", DOCS, {}, SCHEMES)
    assert entry == {"field": "scheme", "label": "Kind", "values": [
        {"value": "LIT", "label": "Literature", "n": 1}, {"value": "ADR", "label": "Decisions", "n": 2}]}
    assert held == [[1], [1], [0]]


def test_values_keep_the_record_s_order_and_its_words_where_schemes_agree() -> None:
    entry, held = filter_of("status", DOCS, {"ADR-1": ["Active"], "LIT-1": ["Active", "Stray"]}, SCHEMES)
    assert entry["values"] == [
        {"value": "Active", "label": "Active", "n": 2},      # called two things, so called by its own name
        {"value": "Proposed", "label": "Offered", "n": 1},   # ADR-2 doesn't write one: its scheme's default
        {"value": "Stray", "label": "Stray", "n": 1}]        # undeclared, so last; `Rejected`, held by none, isn't offered
    assert held == [[0], [1], [0, 2]]


def test_a_field_with_no_vocabulary_lists_what_documents_hold() -> None:
    entry, held = filter_of("year", DOCS, {"LIT-1": ["1999", "1999"]}, SCHEMES)
    assert entry == {"field": "year", "label": "Year", "values": [{"value": "1999", "label": "1999", "n": 1}]}
    assert held == [[], [], [0]]
    assert filter_of("short_name", DOCS, {}, SCHEMES)[0]["label"] == "Short name"
