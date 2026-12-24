# tests/test_publication.py
"""views.yaml's `files` and `queries`: the markdown files a publication writes, and the named queries a
composition's passages ask for (MA-ADR-025), resolved and refused by name before anything is written."""

import pytest

from mantle.publication import resolve_publication

RECORD = {
    "schemes": {"DP": {"fields": {"status": {"values": [
        {"value": "Active", "groups": ["in_force"]}, {"value": "Proposed", "groups": ["undecided"]},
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


@pytest.mark.parametrize("spec, message", [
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
