# tests/test_affected.py
"""Which bindings a change affects (dmarx/mantle#128): a changed path a binding reads, a changed document of
a scheme it reads, and a changed slice of the publication it is laid out from, each with its reason."""

from mantle.affected import affected
from mantle.read_sets import read_sets

from test_read_sets import DOCS, PUBLICATION, SCHEMES

DIRS = {"SEC": "record/passages.d", "EXEC": "record/summaries.d", "SYNTHESIS": "record/syntheses.d",
        "DP": "record/principles.d", "LINE": "record/lines.d"}


def run(paths, base=None, head=PUBLICATION):
    sets = read_sets(head, DOCS, list(DIRS))
    base_sets = read_sets(base, DOCS, list(DIRS)) if base is not None else None
    return affected(sets, paths, DIRS, base_sets)


def test_a_passage_selects_the_compositions_that_lay_it_out() -> None:
    out = run(["record/passages.d/SEC-005.md"])
    assert set(out) == {"current-account", "argued"}  # the outline's SQL names no scheme: it may read any document
    assert "record/passages.d/SEC-005.md" in out["current-account"][0]


def test_a_document_selects_the_bindings_reading_its_scheme_and_those_reading_every_document() -> None:
    out = run(["record/summaries.d/EXEC-tmp1.md"])  # not in the export: new, or deleted
    assert set(out) == {"current-account", "exec-index", "argued"}
    assert "EXEC" in out["exec-index"][0] and "every" in out["argued"][0]


def test_a_journal_entry_selects_its_books_and_a_path_nothing_reads_selects_nothing() -> None:
    assert set(run(["record/devlog.d/2026/12/31/1.md"])) == {"devlog"}
    assert run(["burn/current-account.md", "scratch/notes.txt"]) == {}


def test_luria_yaml_selects_the_record_description() -> None:
    assert "record" in run(["luria.yaml"], base=PUBLICATION)


def test_with_a_base_a_configuration_change_selects_only_bindings_whose_slice_changed() -> None:
    base = {**PUBLICATION, "queries": {**PUBLICATION["queries"], "current-account": {"select": "sql", "sql": "SELECT 1"},
                                       "unused": {"select": "generated"}}}
    out = run(["views.yaml"], base=base)
    assert set(out) == {"current-account"}
    assert "queries.current-account" in out["current-account"][0]


def test_a_table_changed_under_a_query_is_named() -> None:
    base = {**PUBLICATION, "tables": {**PUBLICATION["tables"], "live": "SELECT 2 FROM docs d WHERE d.scheme = 'SYNTHESIS'"}}
    assert "tables.live" in run(["views.yaml"], base=base)["current-account"][0]


def test_a_binding_new_in_the_head_is_affected() -> None:
    base = {**PUBLICATION, "files": PUBLICATION["files"][1:]}
    assert "newly bound" in run(["views.yaml"], base=base)["current-account"][0]


def test_without_a_base_a_configuration_change_selects_every_binding() -> None:
    out = run(["views.yaml"])
    assert set(out) == {f["name"] for f in PUBLICATION["files"]}
    assert "no base" in out["line"][0]
