# tests/test_site_templates.py
"""views.yaml's `templates`: a site's own file for a page mantle ships (ADR-tmpu7xfp)."""
import pytest

from mantle.site_templates import resolve_templates


def test_a_site_names_only_the_pages_it_lays_out_itself() -> None:
    assert resolve_templates({}) == {}
    assert resolve_templates({"templates": {"search": "templates/search.jsx"}}) == {"search": "templates/search.jsx"}


@pytest.mark.parametrize("own, message", [
    ({"serach": "a.jsx"}, "`serach` is not a page mantle has a template for; those are browse, chapter, docs, document, graph, header, home, list, manuscript, search, talk, term, terms"),
    ({"search": "../a.jsx"}, "templates.search: a template is an .mdx or .jsx file of the repository"),
    (["search"], "must name a file for each page"),
])
def test_refused_by_name(own, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_templates({"templates": own})
