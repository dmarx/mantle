# tests/test_views.py
"""views.py: views.yaml and the record's schemes resolve to concrete list views, or are refused by name."""

import pytest

from mantle.views import BUILTIN, View, resolve, sort_key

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


def test_a_column_says_whether_it_holds_a_vocabulary_and_many_values() -> None:
    """A list links a vocabulary value to where its value leads, and splits a many-valued cell
    (joined ", " in the data) into its values: the column says which it is."""
    config = {**CONFIG, "schemes": {**CONFIG["schemes"], "LIT": {"columns": ["code", "title", "status", "tags", "published"]}}}
    lit = next(v for v in resolve(config, META, PRESENT) if v.name == "LIT")
    assert {c.name: (c.vocabulary, c.many) for c in lit.columns} == {
        "code": (False, False), "title": (False, False), "status": (True, False), "tags": (True, True), "published": (False, False)}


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


# The document page's layout (ADR-017): which fields a scheme's header line shows, and
# which its facts leave out. The page names no field of its own beyond code and title.
LAYOUT = {**CONFIG, "default": {**CONFIG["default"], "document": {"header": ["status", "date"], "hide": ["summary"]}},
          "schemes": {**CONFIG["schemes"], "LIT": {**CONFIG["schemes"]["LIT"], "document": {"header": ["status", "published"]}}}}


def test_a_scheme_overrides_its_document_layout_key_by_key() -> None:
    views = {v.name: v for v in resolve(LAYOUT, META, PRESENT)}
    assert (views["LIT"].header, views["LIT"].hide) == (["status", "published"], ["summary"])
    assert (views["LEAD"].header, views["LEAD"].hide) == (["status", "date"], ["summary"])


def test_with_no_document_layout_the_header_shows_nothing_and_the_facts_hide_nothing() -> None:
    lit = next(v for v in resolve(CONFIG, META, PRESENT) if v.name == "LIT")
    assert (lit.header, lit.hide) == ([], [])


def test_formerly_is_hidden_wherever_documents_carry_it_whatever_the_layout_says() -> None:
    """`formerly` is luria's record of the temporary codes a document was filed under: bookkeeping,
    not a fact a reader acts on (ADR-017 v4). It joins whatever the layout hides."""
    present = {**PRESENT, "LIT": PRESENT["LIT"] | {"formerly"}}
    views = {v.name: v for v in resolve(CONFIG, META, present)}
    assert (views["LIT"].hide, views["LEAD"].hide) == (["formerly"], [])
    config = {**CONFIG, "default": {**CONFIG["default"], "document": {"hide": ["published"]}}}
    views = {v.name: v for v in resolve(config, META, present)}
    assert views["LIT"].hide == ["published", "formerly"]


def test_a_layout_may_name_formerly_in_hide_without_it_appearing_twice() -> None:
    present = {**PRESENT, "LIT": PRESENT["LIT"] | {"formerly"}}
    config = {**CONFIG, "default": {**CONFIG["default"], "document": {"hide": ["formerly"]}}}
    lit = next(v for v in resolve(config, META, present) if v.name == "LIT")
    assert lit.hide == ["formerly"]


def test_a_default_header_field_a_scheme_lacks_is_left_out_and_reported() -> None:
    config = {**CONFIG, "default": {**CONFIG["default"], "document": {"header": ["status", "published"]}}}
    left = []
    views = {v.name: v for v in resolve(config, META, PRESENT, dropped=left.append)}
    assert views["LEAD"].header == ["status"]
    assert left == ["LEAD: default header field `published` left out: no document of the scheme carries it"]


def test_a_default_hidden_field_a_scheme_lacks_is_skipped_without_a_report() -> None:
    """Hiding a field a scheme doesn't have changes nothing on its pages, so there is nothing to report."""
    config = {**CONFIG, "default": {**CONFIG["default"], "document": {"hide": ["published"]}}}
    left = []
    views = {v.name: v for v in resolve(config, META, PRESENT, dropped=left.append)}
    assert (views["LIT"].hide, views["LEAD"].hide) == (["published"], [])
    assert left == []


def test_a_default_hidden_field_no_scheme_has_is_refused() -> None:
    """A name no scheme declares and no document carries is a misspelling: it would hide nothing anywhere."""
    config = {**CONFIG, "default": {**CONFIG["default"], "document": {"hide": ["publshed"]}}}
    with pytest.raises(ValueError, match="default hidden field `publshed` is a field of no scheme"):
        resolve(config, META, PRESENT)


@pytest.mark.parametrize("document, message", [
    ({"header": ["tags"]}, "LIT: header field `tags` takes many values; the header shows one value per field"),
    ({"header": ["nonesuch"]}, "LIT: header field `nonesuch` is neither a document field"),
    ({"hide": ["nonesuch"]}, "LIT: hidden field `nonesuch` is neither a document field"),
    ({"header": "status"}, r"LIT: document.header must be a list of fields"),
    ({"aside": ["status"]}, r"LIT: `aside` is not a document layout key \(header, hide\)"),
    (["status"], r"LIT: `document` maps `header` and `hide` to lists of fields"),
])
def test_a_document_layout_is_refused_by_name(document, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve({**CONFIG, "schemes": {"LIT": {"document": document}}}, META, PRESENT)


def test_a_document_layout_may_name_the_scheme() -> None:
    """The page shows each document's scheme as a fact; views.yaml may place or hide it like a field."""
    config = {"default": {"columns": ["code"], "document": {"header": ["scheme"], "hide": ["scheme"]}}}
    view = resolve(config, META, {})[0]
    assert (view.header, view.hide) == (["scheme"], ["scheme"])


def test_a_list_column_may_not_name_the_scheme() -> None:
    """A list is one scheme's: a scheme column would say the same thing on every row."""
    with pytest.raises(ValueError, match="scheme"):
        resolve({"default": {"columns": ["code"]}, "schemes": {"LIT": {"columns": ["code", "scheme"]}}}, META, {})


def test_a_publication_with_no_default_gets_one() -> None:
    """A record that binds only files (luria's examples, moved off luria's renderers) still gets a list view
    per scheme: code, title and status, sorted by number."""
    views = {v.name: v for v in resolve({"files": {}}, META, PRESENT)}
    assert set(views) == set(META["schemes"])
    lit = views["LIT"]
    assert [c.name for c in lit.columns][:2] == ["code", "title"]


def test_a_default_that_sets_one_key_keeps_the_rest_of_mantles() -> None:
    """A list with no sort can't be shown, so columns alone must not take the sorts away."""
    views = {v.name: v for v in resolve({"default": {"columns": ["code", "title"]}}, META, {})}
    assert [c.name for c in views["LEAD"].columns] == ["code", "title"]
    assert "number" in views["LEAD"].sorts
    assert {v.name: v for v in resolve({"default": {"filters": []}}, META, {})}["LEAD"].filters == []
