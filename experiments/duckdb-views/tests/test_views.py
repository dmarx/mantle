# experiments/duckdb-views/tests/test_views.py
"""views.py: views.yaml and the record's schemes resolve to concrete list views, or are refused by name."""

import pytest

from views import BUILTIN, View, resolve, sort_key

META = {"schemes": {
    "LIT": {"title": "Works", "blurb": "One per work.", "fields": {
        "status": {"label": "Lit statuses", "many": False, "values": [
            {"value": "Active", "label": "In the anthology", "blurb": "worth reading"},
            {"value": "Rejected", "label": "Rejected", "blurb": "not"}]},
        "tags": {"label": "Topics", "many": True, "values": []}},
        "plain": {"published": {"label": "", "type": "", "many": False, "blurb": ""}}},
    "LEAD": {"title": "Leads", "blurb": "", "fields": {
        "urgency": {"label": "Lead urgencies", "many": False, "values": [
            {"value": "high", "label": "High", "blurb": ""}, {"value": "low", "label": "Low", "blurb": ""}]}},
        "plain": {"priority": {"label": "Priority", "type": "integer", "many": False, "blurb": "", "default": "50"}}},
}}
CONFIG = {"default": {"columns": ["code", "title", "summary", "status"], "sorts": ["number", "title", "status"],
                      "filters": ["status"]},
          "schemes": {"LIT": {"columns": ["code", "title", "status", "published"], "sorts": ["number", "published"]},
                      "LEAD": {"filters": ["status", "urgency"], "sorts": ["number", "priority", "urgency"]}}}
PRESENT = {"LIT": {"summary", "published", "tags"}, "LEAD": {"summary", "urgency", "priority"}}


def test_every_scheme_gets_a_view_with_its_title_and_overrides() -> None:
    views = {v.name: v for v in resolve(CONFIG, META, PRESENT)}
    assert sorted(views) == ["LEAD", "LIT"]
    lit = views["LIT"]
    assert (lit.title, lit.blurb) == ("Works", "One per work.")
    assert [c.name for c in lit.columns] == ["code", "title", "status", "published"]
    assert [c.label for c in lit.columns] == ["Code", "Title", "Status", "Published"]
    assert lit.sorts == ["number", "published"]
    assert views["LEAD"].columns[2].label == "Summary"  # defaults kept where not overridden


def test_code_column_sorts_by_number_and_unsorted_columns_say_so() -> None:
    lit = next(v for v in resolve(CONFIG, META, PRESENT) if v.name == "LIT")
    assert {c.name: c.sort for c in lit.columns} == {"code": "number", "title": None, "status": None, "published": "published"}


def test_filters_carry_declared_values_in_order() -> None:
    lead = next(v for v in resolve(CONFIG, META, PRESENT) if v.name == "LEAD")
    assert [f.field for f in lead.filters] == ["status", "urgency"]
    assert lead.filters[1].label == "Urgency"
    assert [x["value"] for x in lead.filters[1].values] == ["high", "low"]
    assert lead.filters[0].values == []  # LEAD declares no status vocabulary here: the data's values, at build


@pytest.mark.parametrize("patch, message", [
    ({"LIT": {"columns": ["code", "nonesuch"]}}, "LIT: column `nonesuch` is neither a document field"),
    ({"LIT": {"filters": ["tags"]}}, "LIT: filter `tags` takes many values"),
    ({"LIT": {"filters": ["published"]}}, "LIT: filter `published` is not a vocabulary field"),
    ({"NOPE": {}}, "views.yaml names scheme `NOPE`, which the record does not have"),
])
def test_refuses_by_name(patch, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve({**CONFIG, "schemes": {**CONFIG["schemes"], **patch}}, META, PRESENT)


def test_sort_keys_follow_declared_order_and_type() -> None:
    lead = next(v for v in resolve(CONFIG, META, PRESENT) if v.name == "LEAD")
    assert sort_key(lead, "number") == '"number"'
    assert sort_key(lead, "priority") == 'TRY_CAST("priority" AS BIGINT)'
    assert sort_key(lead, "urgency") == """CASE "urgency" WHEN 'high' THEN 0 WHEN 'low' THEN 1 END"""
    assert "number" in BUILTIN and isinstance(lead, View)


def test_a_default_the_scheme_lacks_is_left_out_but_its_own_entry_is_held_to_it() -> None:
    present = {"LIT": {"published", "tags"}, "LEAD": {"urgency", "priority"}}  # no summaries
    left = []
    views = {v.name: v for v in resolve(CONFIG, META, present, dropped=left.append)}
    assert [c.name for c in views["LEAD"].columns] == ["code", "title", "status"]
    assert left == ["LEAD: default column `summary` left out: no document of the scheme carries it"]
    with pytest.raises(ValueError, match="LIT: column `summary`"):
        resolve({**CONFIG, "schemes": {"LIT": {"columns": ["code", "summary"]}}}, META, present)


def test_a_declared_default_is_the_value_of_a_document_that_omits_the_field() -> None:
    lead = next(v for v in resolve(CONFIG, META, PRESENT) if v.name == "LEAD")
    assert lead.defaults == {"priority": "50"}
