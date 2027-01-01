# tests/test_search_fields.py
"""search_fields.py: views.yaml's `search` names the fields indexed with a document's title and body."""
import pytest

from mantle.search_fields import resolve_search, resolve_talk

META = {"schemes": {"LIT": {"fields": {"tags": {}}, "plain": {"summary": {}, "keywords": {}}},
                    "NOTE": {"fields": {}, "plain": {"first_author": {}}}}}


def test_no_search_key_indexes_summary() -> None:
    assert resolve_search({}, META, set()) == ["summary"]


def test_the_fields_named_are_indexed_in_order() -> None:
    assert resolve_search({"search": {"fields": ["keywords", "summary", "tags"]}}, META, set()) == ["keywords", "summary", "tags"]


def test_an_empty_list_indexes_title_and_body_alone() -> None:
    assert resolve_search({"search": {"fields": []}}, META, set()) == []


def test_a_field_only_documents_carry_is_accepted() -> None:
    assert resolve_search({"search": {"fields": ["abstract"]}}, META, {"abstract"}) == ["abstract"]


@pytest.mark.parametrize("search, message", [
    ({"fields": ["abstrct"]}, "search field `abstrct` is neither declared by a scheme nor carried by a document"),
    ({"fields": ["title"]}, "`title` is always indexed"),
    ({"fields": ["body"]}, "`body` is always indexed"),
    ({"fields": "summary"}, "search.fields must be a list"),
    ({"feilds": ["summary"]}, "`feilds` is not a search key"),
    ({"fields": ["summary", "summary"]}, "`summary` is named twice"),
])
def test_a_bad_search_key_is_refused_by_name(search, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_search({"search": search}, META, set())


def test_talk_is_off_unless_the_site_asks_for_it() -> None:
    assert resolve_talk({}, META, set()) is None
    assert resolve_talk({"search": {"fields": ["summary"]}}, META, set()) is None


def test_talk_reads_the_fields_named_in_order() -> None:
    config = {"search": {"talk": {"fields": ["abstract", "summary"]}}}
    assert resolve_talk(config, META, {"abstract"}) == {"fields": ["abstract", "summary"]}
    assert resolve_search(config, META, set()) == ["summary"]  # what is indexed is another setting


@pytest.mark.parametrize("talk, message", [
    (True, "search.talk maps `fields`"),
    ({}, "search.talk maps `fields`"),
    ({"fields": ["summary"], "model": "x"}, "`model` is not a talk key"),
    ({"fields": []}, "search.talk.fields must be a list"),
    ({"fields": "summary"}, "search.talk.fields must be a list"),
    ({"fields": ["summry"]}, "talk field `summry` is neither declared"),
    ({"fields": ["summary", "summary"]}, "`summary` is named twice"),
])
def test_a_bad_talk_key_is_refused_by_name(talk, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_talk({"search": {"talk": talk}}, META, set())
