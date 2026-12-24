# tests/test_publication.py
"""views.yaml's `files` and `queries`: the markdown files a publication writes, and the named queries a
composition's passages ask for (MA-ADR-025), resolved and refused by name before anything is written."""

import pytest

from mantle.publication import resolve_publication

RECORD = {
    "schemes": {"DP": {"title": "Design principles", "dir": "record/principles.d", "index": "docs/dp/README.md",
                       "successor": "superseded_by", "references": {}, "fields": {
        "status": {"label": "status", "vocabulary": "statuses", "closed": True, "default": None, "about": None,
                   "values": [{"value": "Active", "label": "Active", "blurb": "in force", "groups": ["in_force"]},
                              {"value": "Proposed", "groups": ["undecided"]},
                              {"value": "Superseded", "groups": ["retired"]}]}}}},
    "generated": {"schemes": [], "journals": [], "chains": [], "views": [], "paths": {}},
}
SPEC = {
    "files": {"bootloader": {"output": "CLAUDE.md", "layout": "composition", "root": "SEC-001"}},
    "queries": {"principles-in-force": {"select": "documents", "scheme": "DP", "group": "in_force"},
                "generated-files": {"select": "generated"}},
}


def test_resolves_files_and_queries() -> None:
    pub = resolve_publication(SPEC, RECORD)
    assert pub["files"] == [{"name": "bootloader", "output": "CLAUDE.md", "layout": "composition", "root": "SEC-001"}]
    assert pub["queries"]["principles-in-force"] == {"select": "documents", "scheme": "DP", "statuses": ["Active"]}
    assert pub["queries"]["generated-files"] == {"select": "generated"}
    assert pub["generated"] == RECORD["generated"]


def test_no_files_is_no_publication() -> None:
    assert resolve_publication({}, RECORD) == {"files": [], "queries": {}}


def test_a_value_page_binding_carries_what_its_pages_are_written_from() -> None:
    """One file per value of `each:`. Resolved with the field's values and the scheme's paths, so
    publish.mjs needs no record-meta."""
    spec = {"files": {"dp-status": {"layout": "value-page", "each": "DP.status",
                                    "output": "docs/dp/status/{term}.md"}}}
    [f] = resolve_publication(spec, RECORD)["files"]
    assert f["name"] == "dp-status" and f["layout"] == "value-page" and f["output"] == "docs/dp/status/{term}.md"
    assert f["scheme"] == {"prefix": "DP", "dir": "record/principles.d", "index": "docs/dp/README.md",
                           "successor": "superseded_by"}
    assert f["field"]["name"] == "status" and f["field"]["closed"] is True
    assert [v["value"] for v in f["field"]["values"]] == ["Active", "Proposed", "Superseded"]


@pytest.mark.parametrize("spec, message", [
    ({"files": {"x": {"output": "X.md", "layout": "value-page", "each": "DP.status"}}}, "`{term}`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "NOPE.status"}}}, "scheme `NOPE`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "DP.colour"}}}, "`colour`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page"}}}, "`each`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "DP.status", "root": "S"}}},
     "`root`"),
    ({"files": {"x": {"output": "X.md", "layout": "template", "root": "SEC-1"}}}, "layout `template`"),
    ({"files": {"x": {"output": "X.md", "layout": "composition"}}}, "names no `root`"),
    ({"files": {"x": {"output": "X.md", "layout": "composition", "root": "S-1", "colour": 1}}}, "`colour`"),
    ({"files": {"x": {"output": "/abs.md", "layout": "composition", "root": "S-1"}}}, "relative to the record's root"),
    ({"queries": {"q": {"select": "everything"}}}, "selects `everything`"),
    ({"queries": {"q": {"select": "documents", "scheme": "NOPE"}}}, "scheme `NOPE`"),
    ({"queries": {"q": {"select": "documents", "scheme": "DP", "group": "nope"}}}, "group `nope`"),
])
def test_refuses_by_name(spec, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_publication(spec, RECORD)
