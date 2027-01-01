# tests/test_read_sets.py
"""What each binding of a publication reads, statically (dmarx/mantle#128): the files, the schemes'
documents, and the slice of the resolved publication publish.mjs lays it out from. Over-approximate by
design: a binding listed that turns out unchanged costs a regenerated file; one missed is a wrong preview."""

from mantle.read_sets import read_sets, schemes_named

SCHEMES = ["SEC", "EXEC", "SYNTHESIS", "DP"]
DOCS = {
    "SEC-004": {"path": "record/passages.d/SEC-004.md", "scheme": "SEC",
                "frontmatter": {"query": "current-account", "parts": ["SEC-005"]}},
    "SEC-005": {"path": "record/passages.d/SEC-005.md", "scheme": "SEC", "frontmatter": {"preface": ["SEC-006"]}},
    "SEC-006": {"path": "record/passages.d/SEC-006.md", "scheme": "SEC", "frontmatter": {"query": ["gen", "dps"]}},
    "LINE-001": {"path": "record/lines.d/LINE-001.md", "scheme": "LINE", "frontmatter": {}},
}
PUBLICATION = {
    "files": [
        {"name": "current-account", "layout": "composition", "root": "SEC-004", "output": "docs/current-account.md"},
        {"name": "line", "layout": "composition", "root": "term", "each": "lines", "output": "docs/lines/{term}.md",
         "terms": [{"value": "a", "code": "LINE-001", "vocabulary": "lines"}]},
        {"name": "exec-index", "layout": "scheme-index", "output": "docs/summaries/README.md",
         "scheme": {"prefix": "EXEC", "stub": "record/summaries.d/README.stub"}},
        {"name": "record", "layout": "record-description", "output": "docs/record.md"},
        {"name": "devlog", "layout": "journal-book", "output": "docs/devlog", "journal": {"name": "devlog", "dir": "record/devlog.d"}},
        {"name": "argued", "layout": "outline", "output": "docs/argued.md", "view": {"sql": "SELECT * FROM held", "counts": []}},
        {"name": "docs-index", "layout": "docs-index", "output": "docs/README.md", "stub": "record/docs.stub", "entries": []},
    ],
    "queries": {
        "current-account": {"select": "sql", "sql": "SELECT * FROM live JOIN terms t ON t.vocabulary = 'lines' WHERE d.code LIKE 'EXEC-%'"},
        "gen": {"select": "generated"},
        "dps": {"select": "documents", "scheme": "DP"},
        "unused": {"select": "documents", "scheme": "SEC"},
    },
    "tables": {"held": "SELECT 1", "live": "SELECT * FROM docs d WHERE d.scheme = 'SYNTHESIS'", "lonely": "SELECT 1"},
    "vocabularies": {"lines": [{"value": "a", "code": "LINE-001"}]},
    "generated": {"schemes": []},
    "site": "https://example.org/",
}


def sets():
    return read_sets(PUBLICATION, DOCS, SCHEMES + ["LINE"])


def test_a_composition_reads_its_passages_down_parts_and_prefaces_and_each_query_they_name() -> None:
    rs = sets()["current-account"]
    assert rs.paths >= {"record/passages.d/SEC-004.md", "record/passages.d/SEC-005.md", "record/passages.d/SEC-006.md"}
    assert set(rs.slice["queries"]) == {"current-account", "gen", "dps"}
    assert "generated" in rs.slice and "vocabularies" in rs.slice and rs.slice["site"] == "https://example.org/"


def test_a_query_reads_the_tables_it_names_and_the_schemes_they_name() -> None:
    rs = sets()["current-account"]
    assert set(rs.slice["tables"]) == {"live"}
    # EXEC from a code pattern, SYNTHESIS from the table it reads, DP from a documents query.
    assert rs.schemes == {"EXEC", "SYNTHESIS", "DP"}
    assert not rs.every_document


def test_a_vocabulary_read_off_a_scheme_reads_its_terms_documents() -> None:
    assert "record/lines.d/LINE-001.md" in sets()["current-account"].paths
    assert "record/lines.d/LINE-001.md" in sets()["line"].paths


def test_sql_reading_the_record_s_own_tables_and_naming_no_scheme_reads_every_document() -> None:
    assert sets()["argued"].every_document


def test_layouts_read_their_scheme_their_stub_their_journal_or_the_configuration() -> None:
    rs = sets()
    assert rs["exec-index"].schemes == {"EXEC"} and "record/summaries.d/README.stub" in rs["exec-index"].paths
    assert "luria.yaml" in rs["record"].paths
    assert rs["devlog"].prefixes == {"record/devlog.d/"}
    assert "record/docs.stub" in rs["docs-index"].paths


def test_every_binding_reads_its_own_entry() -> None:
    for name, rs in sets().items():
        assert rs.slice["file"]["name"] == name


def test_scheme_literals_are_read_from_quoted_prefixes_and_codes_only() -> None:
    sql = "WHERE scheme = 'EXEC' AND code LIKE 'SEC-%' AND x = 'SECOND' AND y = 'DP-3' AND z = SYNTHESIS"
    assert schemes_named(sql, SCHEMES) == {"EXEC", "SEC", "DP"}


def test_a_template_may_read_anything() -> None:
    """Its code says what it reads only when it runs, so a change to any file may change it (ADR-tmpy9oim)."""
    [rs] = read_sets({"files": [{"name": "t", "layout": "template", "template": "t.mdx"}]}, DOCS, SCHEMES).values()
    assert rs.every_document and rs.every_path
