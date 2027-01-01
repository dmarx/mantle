# tests/test_publication.py
"""views.yaml's `files` and `queries`: the markdown files a publication writes, and the named queries a
composition's passages ask for (MA-ADR-025), resolved and refused by name before anything is written."""

import pytest

from mantle.publication import page_sources, resolve_publication

RECORD = {
    "schemes": {"DP": {"title": "Design principles", "dir": "record/principles.d", "index": "docs/dp/README.md",
                       "successor": "superseded_by", "influence": "influenced_by", "references": {}, "render": "index",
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


def test_a_page_and_a_file_are_laid_out_from_a_template() -> None:
    """ADR-tmpy9oim: a template in place of a root passage, and a `sql` query with no layout, whose rows it reads."""
    record = {**RECORD, "vocabularies": {"lines": [{"value": "a", "label": "A", "blurb": "", "code": "LINE-001"}]}}
    pub = resolve_publication({
        "pages": {"home": {"template": "templates/home.mdx"}, "line": {"template": "templates/line.mdx", "each": "lines"}},
        "files": {"line": {"layout": "template", "template": "templates/line.mdx", "each": "lines", "output": "docs/{term}.md"}},
        "queries": {"rows": {"select": "sql", "sql": "SELECT 1"}}}, record)
    page_sources(pub, {"LINE-001": "record/lines.d/LINE-001.md"})
    home, line = pub["pages"]
    assert home["template"] == home["source"] == "templates/home.mdx" and "root" not in home
    assert line["terms"][0]["source"] == "record/lines.d/LINE-001.md"
    [f] = pub["files"]
    assert (f["layout"], f["template"], f["terms"][0]["value"]) == ("template", "templates/line.mdx", "a")
    assert pub["queries"]["rows"] == {"select": "sql", "sql": "SELECT 1"}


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


def test_a_record_description_binding_is_its_output() -> None:
    """The page's facts are the export's, attached by make_data; views.yaml names only where it goes."""
    spec = {"files": {"record": {"layout": "record-description", "output": "docs/record.md"}}}
    assert resolve_publication(spec, RECORD)["files"] == [
        {"name": "record", "output": "docs/record.md", "layout": "record-description"}]


def test_a_scheme_document_binding_carries_what_the_page_is_written_from() -> None:
    """The scheme's directory (a successor is linked from it), its successor and influence fields, and its
    stub, whose prose the page keeps."""
    spec = {"files": {"principles": {"layout": "scheme-document", "scheme": "DP",
                                     "output": "docs/design-principles.md"}}}
    [f] = resolve_publication(spec, RECORD)["files"]
    assert f == {"name": "principles", "output": "docs/design-principles.md", "layout": "scheme-document",
                 "scheme": {"prefix": "DP", "dir": "record/principles.d", "successor": "superseded_by",
                            "influence": "influenced_by", "stub": "record/principles.d/README.stub"}}


@pytest.mark.parametrize("spec, message", [
    ({"files": {"x": {"output": "docs/{term}/x.md", "layout": "value-page", "each": "DP.status"}}},
     "not in its directory"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-index", "scheme": "NOPE"}}}, "scheme `NOPE`"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-index"}}}, "names no `scheme`"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-document"}}}, "names no `scheme`"),
    ({"files": {"x": {"output": "X.md", "layout": "record-description", "scheme": "DP"}}}, "`scheme`"),
    ({"files": {"x": {"output": "X.md", "layout": "configuration-reference", "root": "S"}}}, "`root`"),
    ({"files": {"x": {"output": "X.md", "layout": "scheme-document", "scheme": "NOPE"}}}, "scheme `NOPE`"),
    ({"files": {"x": {"output": "X.md", "layout": "value-page", "each": "DP.status"}}}, "`{term}`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "NOPE.status"}}}, "scheme `NOPE`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "DP.colour"}}}, "`colour`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page"}}}, "`each`"),
    ({"files": {"x": {"output": "{term}.md", "layout": "value-page", "each": "DP.status", "root": "S"}}},
     "`root`"),
    ({"files": {"x": {"output": "X.md", "layout": "jinja", "root": "SEC-1"}}}, "layout `jinja`"),
    ({"files": {"x": {"output": "X.md", "layout": "template", "root": "SEC-1"}}}, "`root` is not a key of a template"),
    ({"files": {"x": {"output": "X.md", "layout": "template"}}}, "names no `template`"),
    ({"files": {"x": {"output": "X.md", "layout": "template", "template": "../x.mdx"}}}, "an .mdx or .jsx file"),
    ({"pages": {"x": {"template": "x.md"}}}, "an .mdx or .jsx file"),
    ({"pages": {"x": {"template": "x.mdx", "root": "SEC-1"}}}, "both a `root` passage and a `template`"),
    ({"pages": {"x": {"template": "x.mdx", "each": "nope"}}}, "vocabulary `nope`"),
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


# --- sql queries, a composition per term, and pages (ADR-026) -----------------------------------------------

VOCAB = {**RECORD, "vocabularies": {
    "lead-methods": [{"value": "reading", "label": "Reading", "blurb": "read a work"},
                     {"value": "conceptual", "label": "Conceptual", "blurb": "think it through"}],
    "briefs": [{"value": "file-reading", "label": "File a reading", "blurb": "", "code": "BRIEF-001"}]}}


def test_a_sql_query_carries_its_sql_and_its_layout() -> None:
    spec = {"queries": {"rows": {"select": "sql", "sql": "SELECT code FROM docs WHERE scheme = :term",
                                 "layout": "sections", "by": "line", "heading": "{line}", "level": 2,
                                 "then": {"layout": "table", "columns": [{"header": "entry", "value": "{code}"}]}}}}
    q = resolve_publication(spec, VOCAB)["queries"]["rows"]
    assert q["select"] == "sql" and q["sql"].startswith("SELECT") and q["layout"] == "sections"
    assert q["then"] == {"layout": "table", "columns": [{"header": "entry", "value": "{code}"}]}


@pytest.mark.parametrize("query, message", [
    ({"select": "sql", "layout": "list", "item": "{code}"}, "names no `sql`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "grid"}, "layout `grid` is not one of table, list, lines, sections, tree"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "list"}, "a list layout names its `item`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "lines"}, "a lines layout names its `item`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "tree", "again": "{x}"}, "a tree layout names its `item`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "table", "columns": []}, "a table layout names its `columns`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "table", "columns": [{"header": "a"}]}, "each column is a `header` and a `value`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "sections", "heading": "{x}"}, "a sections layout names its `by`"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "list", "item": "{x}", "colour": "red"}, "`colour` is not a key of a list layout"),
    ({"select": "sql", "sql": "SELECT 1", "layout": "sections", "by": "x", "heading": "{x}",
      "then": {"layout": "list"}}, "then: a list layout names its `item`"),
])
def test_a_sql_query_is_refused_by_name(query, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_publication({"queries": {"q": query}}, VOCAB)


def test_a_composition_per_term_writes_a_file_per_term_of_its_vocabulary() -> None:
    spec = {"files": {"backlog": {"layout": "composition", "root": "SEC-001", "each": "lead-methods",
                                  "output": "docs/backlog/{term}.md"}}}
    [f] = resolve_publication(spec, VOCAB)["files"]
    assert f["each"] == "lead-methods" and [t["value"] for t in f["terms"]] == ["reading", "conceptual"]
    # Each term names its vocabulary, which a query reads as `:vocabulary`, so one query serves two vocabularies' pages.
    assert {t["vocabulary"] for t in f["terms"]} == {"lead-methods"}


def test_a_composition_rooted_at_each_term_s_own_document() -> None:
    """`root: term`: each term of a vocabulary read off a scheme is laid out from its own document."""
    spec = {"files": {"briefs": {"layout": "composition", "root": "term", "each": "briefs",
                                 "output": "docs/briefs/{term}.md"}}}
    [f] = resolve_publication(spec, VOCAB)["files"]
    assert f["root"] == "term" and f["terms"][0]["code"] == "BRIEF-001"


@pytest.mark.parametrize("binding, message", [
    ({"layout": "composition", "root": "SEC-1", "each": "nope", "output": "a/{term}.md"}, "vocabulary `nope` is not one of"),
    ({"layout": "composition", "root": "SEC-1", "each": "lead-methods", "output": "a/b.md"}, "names `{term}`"),
    ({"layout": "composition", "root": "SEC-1", "output": "a/{term}.md"}, "`{term}` in its `output` but no `each`"),
    ({"layout": "composition", "root": "term", "each": "lead-methods", "output": "a/{term}.md"},
     "`root: term` needs a vocabulary read off a scheme's documents; `lead-methods` is not"),
])
def test_a_composition_per_term_is_refused_by_name(binding, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_publication({"files": {"x": binding}}, VOCAB)


def test_a_page_is_a_composition_the_site_shows() -> None:
    """`pages:` binds a composition to the site's `#/page/NAME` (and `#/page/NAME/TERM`), not to a file."""
    spec = {"pages": {"backlog": {"root": "SEC-001", "each": "lead-methods", "title": "Backlog"},
                      "account": {"root": "SEC-002"}}}
    pub = resolve_publication(spec, VOCAB)
    assert pub["files"] == []
    backlog, account = pub["pages"]
    assert backlog["name"] == "backlog" and backlog["title"] == "Backlog" and len(backlog["terms"]) == 2
    assert account == {"name": "account", "root": "SEC-002", "title": "account", "list": "lines"}


def test_browse_lists_a_page_s_terms_as_told_and_each_page_names_its_file() -> None:
    from mantle.publication import page_sources
    vocab = {**VOCAB, "vocabularies": {**VOCAB["vocabularies"], "briefs": [{"value": "a", "label": "A", "code": "BRIEF-001"}]}}
    pub = resolve_publication({"pages": {"backlog": {"root": "SEC-001", "each": "lead-methods", "list": "inline"},
                                         "brief": {"root": "term", "each": "briefs", "list": "none"}}}, vocab)
    assert [p["list"] for p in pub["pages"]] == ["inline", "none"]
    page_sources(pub, {"SEC-001": "record/passages.d/SEC-001.md", "BRIEF-001": "record/briefs.d/BRIEF-001.md"})
    backlog, brief = pub["pages"]
    assert backlog["source"] == backlog["terms"][0]["source"] == "record/passages.d/SEC-001.md"  # a term no document defines
    assert brief["terms"][0]["source"] == "record/briefs.d/BRIEF-001.md"
    with pytest.raises(ValueError, match="pages.x: `list` says how Browse lists it: lines, inline, none, not `rows`"):
        resolve_publication({"pages": {"x": {"root": "SEC-001", "list": "rows"}}}, VOCAB)


def test_a_page_is_refused_a_key_it_does_not_take() -> None:
    with pytest.raises(ValueError, match="pages.x: `output` is not a key of a page"):
        resolve_publication({"pages": {"x": {"root": "SEC-1", "output": "a.md"}}}, VOCAB)


def test_a_sql_query_names_a_status_group_rather_than_its_statuses() -> None:
    """`:group(SCHEME.group)` is the group's statuses, as the record declares them, so the SQL keeps no copy."""
    spec = {"queries": {"q": {"select": "sql", "layout": "list", "item": "{code}",
                              "sql": "SELECT code FROM docs WHERE status IN :group(DP.in_force)"}}}
    assert resolve_publication(spec, VOCAB)["queries"]["q"]["sql"] == "SELECT code FROM docs WHERE status IN ('Active')"
    bad = {"queries": {"q": {**spec["queries"]["q"], "sql": "SELECT 1 WHERE x IN :group(DP.gone)"}}}
    with pytest.raises(ValueError, match="group `gone` is not declared on DP's status"):
        resolve_publication(bad, VOCAB)


def test_a_publication_carries_the_record_s_vocabularies_for_the_terms_table() -> None:
    """publish.mjs loads them as `terms`, so SQL can follow a vocabulary's order without a copy of it."""
    pub = resolve_publication({"queries": {}}, VOCAB)
    assert pub["vocabularies"]["lead-methods"][0]["value"] == "reading"


def test_tables_are_named_sql_every_query_can_read() -> None:
    """`tables:` names SQL created as a table before any query runs, so queries share it, not copy it."""
    pub = resolve_publication({"tables": {"open_leads": "SELECT code FROM docs WHERE status IN :group(DP.in_force)"}}, VOCAB)
    assert list(pub["tables"]) == ["held", "groups", "open_leads"]
    assert pub["tables"]["open_leads"] == "SELECT code FROM docs WHERE status IN ('Active')"


def test_a_query_reads_relations_from_either_side_in_held() -> None:
    """`held` is the reading chains and patterns start from (graph_sql.held_cte), so SQL needs no copy of the
    converses: a relation stored on one side only, its own converse or another's, reads from both."""
    duckdb = pytest.importorskip("duckdb")
    record = {"schemes": {"C": {"references": {
        "complements": {"schemes": ["C"], "converse": "complements"},
        "rests_on": {"schemes": ["C"], "converse": "supports"},
        "supports": {"schemes": ["C"], "converse": "rests_on"}}}}}
    pub = resolve_publication({"queries": {"q": {"select": "sql", "sql": "SELECT 1", "layout": "list", "item": "x"}}}, record)
    con = duckdb.connect()
    con.execute("CREATE TABLE nodes AS SELECT * FROM (VALUES ('C-1', 'C'), ('C-2', 'C'), ('C-3', 'C')) t(code, scheme)")
    con.execute("CREATE TABLE edges AS SELECT * FROM (VALUES ('C-1', 'complements', 'C-2'), ('C-3', 'supports', 'C-1'))"
                " t(source, relation, target)")
    con.execute(f"CREATE VIEW held AS {pub['tables']['held']}")
    assert sorted(con.execute("SELECT * FROM held").fetchall()) == [
        ("C-1", "complements", "C-2"), ("C-1", "rests_on", "C-3"), ("C-2", "complements", "C-1"), ("C-3", "supports", "C-1")]


@pytest.mark.parametrize("tables, message", [
    ({"docs": "SELECT 1"}, "`docs` is one of mantle's own tables"),
    ({"held": "SELECT 1"}, "`held` is one of mantle's own tables"),
    ({"open-leads": "SELECT 1"}, "`open-leads` is not a SQL name"),
    ({"t": ""}, "`t` names no SQL"),
])
def test_a_table_is_refused_by_name(tables, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_publication({"tables": tables}, VOCAB)


def test_a_site_is_passed_on_so_a_file_links_a_site_route_against_it():
    """`site:` is the published site's URL: in a file, a link to one of its
    routes (`#/page/...`) is written against it (ADR-026)."""
    assert resolve_publication({"site": "https://e.org/r/"}, RECORD)["site"] == "https://e.org/r/"
    assert "site" not in resolve_publication({}, RECORD)
    for bad in ("e.org/r/", "https://e.org/r", 3):
        with pytest.raises(ValueError, match="site"):
            resolve_publication({"site": bad}, RECORD)


def test_a_journal_book_binding_writes_a_journal_into_a_directory():
    """`journal-book`: a journal's books and index, into the directory `output` names (luria's journal books)."""
    record = {**RECORD, "journals": {"devlog": {"title": "Development log", "blurb": "", "granularity": "month",
                                                "dir": "record/devlog.d", "output": "docs/devlog"}}}
    spec = {"files": {"log": {"layout": "journal-book", "journal": "devlog", "output": "docs/devlog"}}}
    [f] = resolve_publication(spec, record)["files"]
    assert f == {"name": "log", "output": "docs/devlog", "layout": "journal-book",
                 "journal": {"name": "devlog", "title": "Development log", "blurb": "", "granularity": "month",
                             "dir": "record/devlog.d"}}
    for bad, why in (({"journal": "nope", "output": "d"}, "devlog"), ({"output": "d"}, "names no `journal`"),
                     ({"journal": "devlog", "output": "d/x.md"}, "directory")):
        with pytest.raises(ValueError, match=why):
            resolve_publication({"files": {"log": {"layout": "journal-book", **bad}}}, record)


def test_a_value_page_links_the_index_this_publication_binds() -> None:
    """luria 3.0 writes no index, so the record names none: the index a value page links back to is the
    scheme-index binding's, wherever the publication puts it."""
    record = {**RECORD, "schemes": {"DP": {**RECORD["schemes"]["DP"], "index": "", "value_pages": {}}}}
    spec = {"files": {"dp-index": {"layout": "scheme-index", "scheme": "DP", "output": "docs/principles/README.md"},
                      "dp-status": {"layout": "value-page", "each": "DP.status",
                                    "output": "docs/principles/status/{term}.md"}}}
    index, page = resolve_publication(spec, record)["files"]
    assert page["scheme"]["index"] == "docs/principles/README.md"
    assert index["valuePages"] == {"status": "docs/principles/status/{term}.md"}


def test_a_value_page_over_a_field_no_vocabulary_declares_is_open() -> None:
    """luria grouped a field it had no vocabulary for (the axis, or a plain `tags`) by the values the documents
    hold, and wrote a page for each: so does a value page."""
    spec = {"files": {"dp-tags": {"layout": "value-page", "each": "DP.tags", "output": "docs/dp/tags/{term}.md"}}}
    [page] = resolve_publication(spec, RECORD)["files"]
    assert page["field"]["name"] == "tags" and page["field"]["closed"] is False
    assert page["field"]["values"] == [] and page["field"]["many"] is True


def test_a_query_reads_each_scheme_s_status_groups_from_groups() -> None:
    """`groups`: which group each value of a field is in, per scheme, so one query can select every scheme's
    undecided documents in that scheme's own words (luria's pending-decisions, LU-ADR-171)."""
    duckdb = pytest.importorskip("duckdb")
    pub = resolve_publication({"queries": {"q": {"select": "sql", "sql": "SELECT 1", "layout": "list", "item": "x"}}}, VOCAB)
    assert list(pub["tables"])[:2] == ["held", "groups"]
    rows = duckdb.sql(pub["tables"]["groups"]).fetchall()
    assert ("DP", "status", "in_force", "Active") in rows
    assert all(len(r) == 4 for r in rows)


def test_groups_is_a_table_with_no_rows_where_the_record_declares_no_group() -> None:
    duckdb = pytest.importorskip("duckdb")
    record = {"schemes": {"C": {"references": {}, "fields": {"status": {"values": [{"value": "Open"}]}}}}}
    pub = resolve_publication({"queries": {"q": {"select": "sql", "sql": "SELECT 1", "layout": "list", "item": "x"}}}, record)
    rel = duckdb.sql(pub["tables"]["groups"])
    assert rel.columns == ["scheme", "field", "name", "value"] and rel.fetchall() == []


@pytest.mark.parametrize("name", ["groups", "citations"])
def test_a_table_may_not_shadow_groups_or_citations(name) -> None:
    with pytest.raises(ValueError, match=f"`{name}` is one of mantle's own tables"):
        resolve_publication({"tables": {name: "SELECT 1"}}, VOCAB)
def test_a_documents_binding_writes_each_document_of_a_scheme_where_it_says() -> None:
    """`documents`: where each one is written is the document's own `path` (documents.js), read at publish."""
    [f] = resolve_publication({"files": {"docs": {"layout": "documents", "scheme": "DP"}}}, RECORD)["files"]
    assert f == {"name": "docs", "layout": "documents", "scheme": "DP", "field": "path"}
    [g] = resolve_publication({"files": {"docs": {"layout": "documents", "scheme": "DP", "field": "file"}}},
                              RECORD)["files"]
    assert g["field"] == "file"
    for bad, why in (({}, "names no `scheme`"), ({"scheme": "NOPE"}, "not one of this record's"),
                     ({"scheme": "DP", "output": "x.md"}, "`output` is not a key"),
                     ({"scheme": "DP", "field": "a b"}, "names a frontmatter field")):
        with pytest.raises(ValueError, match=why):
            resolve_publication({"files": {"docs": {"layout": "documents", **bad}}}, RECORD)


def test_a_docs_index_lists_the_pages_the_publication_writes() -> None:
    """The docs map a fresh luria record used to hand-keep (luria's `docs/README.md` scaffold): every page
    another binding writes, in binding order, titled and described from the record. Not itself, not a value
    page (its index links it), not a `documents` binding (each document says where it goes)."""
    record = {**RECORD, "journals": {"devlog": {"title": "Development log", "blurb": "dated notes", "granularity": "month",
                                                "dir": "record/devlog.d"}}}
    record["schemes"] = {"DP": {**RECORD["schemes"]["DP"], "blurb": "standing values"}}
    spec = {"files": {
        "docs-index": {"layout": "docs-index", "output": "docs/README.md"},
        "dp-index": {"layout": "scheme-index", "scheme": "DP", "output": "docs/dp/README.md"},
        "dp-tags": {"layout": "value-page", "each": "DP.tags", "output": "docs/dp/tags/{term}.md"},
        "devlog-books": {"layout": "journal-book", "journal": "devlog", "output": "docs/devlog"},
        "record": {"layout": "record-description", "output": "docs/record.md"},
        "bootloader": {"output": "CLAUDE.md", "layout": "composition", "root": "SEC-001"},
    }}
    [f] = [f for f in resolve_publication(spec, record)["files"] if f["layout"] == "docs-index"]
    assert f["output"] == "docs/README.md" and f["stub"] == ""
    assert f["entries"] == [
        {"label": "Design principles", "output": "docs/dp/README.md", "blurb": "standing values"},
        {"label": "Development log", "output": "docs/devlog/README.md", "blurb": "dated notes"},
        {"label": "The record", "output": "docs/record.md",
         "blurb": "the shape this project gave its record: the document families, where each is filed, and what to type to file one"},
        {"label": "bootloader", "output": "CLAUDE.md", "blurb": ""},
    ]


def test_a_docs_index_takes_a_stub() -> None:
    spec = {"files": {"docs-index": {"layout": "docs-index", "output": "docs/README.md", "stub": "record/docs.stub"}}}
    [f] = resolve_publication(spec, RECORD)["files"]
    assert f["stub"] == "record/docs.stub" and f["entries"] == []
