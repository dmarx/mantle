# tests/test_publication.py
"""views.yaml's `files` and `queries`: the markdown files a publication writes, and the named queries a
composition's passages ask for (MA-ADR-025), resolved and refused by name before anything is written."""

import pytest

from mantle.publication import resolve_publication

RECORD = {
    "schemes": {"DP": {"title": "Design principles", "dir": "record/principles.d", "index": "docs/dp/README.md",
                       "successor": "superseded_by", "references": {}, "render": "index",
                       "stub": "record/principles.d/README.stub", "axis": "tags", "grouped": ["tags", "status"],
                       "legend": [{"value": "Active", "label": "Active", "blurb": "in force"}],
                       "value_pages": {"tags": "docs/dp/tags/{term}.md"}, "fields": {
        "status": {"label": "status", "vocabulary": "statuses", "closed": True, "default": None, "about": None, "many": False,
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


def test_a_scheme_index_binding_carries_its_grouped_fields_and_value_pages() -> None:
    """The axis first, then the other grouped fields; a grouped field no vocabulary declares is an open field
    with no declared values. Value pages are luria's views' and this publication's own."""
    spec = {"files": {"dp-index": {"layout": "scheme-index", "scheme": "DP", "output": "docs/dp/README.md"},
                      "dp-status": {"layout": "value-page", "each": "DP.status", "output": "docs/dp/status/{term}.md"}}}
    f = resolve_publication(spec, RECORD)["files"][0]
    assert f["layout"] == "scheme-index" and f["output"] == "docs/dp/README.md"
    assert f["scheme"]["axis"] == "tags" and f["scheme"]["stub"] == "record/principles.d/README.stub"
    assert f["scheme"]["legend"] == RECORD["schemes"]["DP"]["legend"]
    assert [x["name"] for x in f["fields"]] == ["tags", "status"]
    assert f["fields"][0] == {"name": "tags", "closed": False, "many": True, "default": None, "values": []}
    assert f["valuePages"] == {"tags": "docs/dp/tags/{term}.md", "status": "docs/dp/status/{term}.md"}


@pytest.mark.parametrize("spec, message", [
    ({"files": {"x": {"output": "docs/{term}/x.md", "layout": "value-page", "each": "DP.status"}}},
     "not in its directory"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-index", "scheme": "NOPE"}}}, "scheme `NOPE`"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-index"}}}, "names no `scheme`"),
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


def test_a_chain_binding_is_the_chains_view_written_where_the_binding_says() -> None:
    """The chain is luria's (what it walks); where its page is written is the publication's (luria ADR-171)."""
    from test_graph_sql import META
    record = {**RECORD, **META}
    spec = {"files": {"lines": {"layout": "chain", "chain": "line", "output": "docs/pages/lines.md"},
                      "drawn": {"layout": "outline", "patterns": ["drawn_from"], "output": "docs/drawn.md"}}}
    lines, drawn = resolve_publication(spec, record)["files"]
    assert lines["layout"] == "chain" and lines["output"] == "docs/pages/lines.md"
    assert lines["view"]["kind"] == "chain" and lines["view"]["output"] == "docs/pages/lines.md"
    assert "WITH RECURSIVE" in lines["view"]["sql"] and lines["view"]["title"] == "Lines"
    assert drawn["view"]["kind"] == "outline" and [p["name"] for p in drawn["view"]["patterns"]] == ["drawn_from"]
    assert len(drawn["view"]["counts"]) == 1


@pytest.mark.parametrize("spec, message", [
    ({"files": {"x": {"output": "X.md", "layout": "chain", "chain": "nope"}}}, "chain `nope`"),
    ({"files": {"x": {"output": "X.md", "layout": "chain"}}}, "names no `chain`"),
    ({"files": {"x": {"output": "X.md", "layout": "outline", "patterns": ["nope"]}}}, "pattern `nope`"),
    ({"files": {"x": {"output": "X.md", "layout": "outline", "patterns": []}}}, "names no `patterns`"),
])
def test_a_graph_binding_names_what_luria_declares(spec, message) -> None:
    from test_graph_sql import META
    record = {**RECORD, **META}
    with pytest.raises(ValueError, match=message):
        resolve_publication(spec, record)
