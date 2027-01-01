# tests/test_record_meta.py
"""record_meta.py describes a record's schemes as luria's loader reads them (mantle's own record is the fixture)."""

from pathlib import Path

from mantle.record_meta import describe

MANTLE = Path(__file__).resolve().parents[1]


def test_schemes_carry_title_blurb_and_vocabularies() -> None:
    meta = describe(MANTLE)
    adr = meta["schemes"]["ADR"]
    assert adr["title"] == "Decisions"
    assert adr["blurb"].startswith("A decision about how the project works")
    status = adr["fields"]["status"]
    assert status["many"] is False
    assert status["closed"] is True and adr["fields"]["tags"]["closed"] is False  # adr-tags is open
    values = [v["value"] for v in status["values"]]
    assert "Active" in values and "Superseded" in values
    assert all(set(v) == {"value", "label", "blurb", "groups"} for v in status["values"])


def test_every_scheme_has_a_title_even_undeclared() -> None:
    meta = describe(MANTLE)
    assert all(s["title"] for s in meta["schemes"].values())


def test_defaults_are_text_as_the_export_writes_values() -> None:
    from mantle.record_meta import _default
    assert _default(50) == "50"
    assert _default(("a", "b")) == ["a", "b"]
    assert _default(None) is None


def test_references_chains_and_patterns_are_described() -> None:
    meta = describe(MANTLE)
    assert set(meta) == {"site", "schemes", "chains", "patterns", "generated", "vocabularies", "journals"}
    refs = [r for s in meta["schemes"].values() for r in s["references"].values()]
    assert refs and all(set(r) == {"label", "schemes", "converse", "blurb"} for r in refs)


def test_status_values_carry_the_groups_the_record_declares_them_in() -> None:
    """luria gives no status word a meaning (LU-ADR-167); the record groups them, and mantle reports the groups."""
    meta = describe(MANTLE)
    groups = {v["value"]: v["groups"] for v in meta["schemes"]["ADR"]["fields"]["status"]["values"]}
    assert groups == {"Active": ["citable"], "Proposed": ["undecided"], "Deferred": ["undecided"],
                      "Superseded": [], "Rejected": []}
    retro = {v["value"]: v["groups"] for v in meta["schemes"]["RETRO"]["fields"]["status"]["values"]}
    assert retro == {"Draft": ["undecided"], "Accepted": ["citable"], "Superseded": []}


def test_a_field_with_no_groups_carries_none() -> None:
    tags = describe(MANTLE)["schemes"]["ADR"]["fields"]["tags"]["values"]
    assert tags and all("groups" not in v for v in tags)


def test_the_site_title_is_the_repository_s_name() -> None:
    """luria 3.0 has no `site.title` (luria ADR-178): the record's title is its repository's name, which
    views.yaml `title` overrides when the site is built."""
    assert describe(MANTLE)["site"] == {"title": MANTLE.name}


def test_a_vocabulary_field_names_its_vocabulary_and_says_what_it_is() -> None:
    meta = describe(MANTLE)
    status = meta["schemes"]["ADR"]["fields"]["status"]
    assert status["vocabulary"] and isinstance(status["blurb"], str)


SOURCED = """\
issue_url: https://example.test/issues/{n}
vocabularies:
  statuses:
    Active: {}
  topics:
    source: TOPIC
schemes:
  TOPIC:
    title: Topics
    blurb: what an entry is about
    dir: record/topics.d
    fields:
      status: {vocabulary: statuses}
      slug: {unique: true}
  NOTE:
    dir: record/notes.d
    fields:
      status: {vocabulary: statuses}
      tags: {vocabulary: topics, many: true}
"""


def _doc(path: Path, front: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"---\nstatus: Active\nversion: 1\n{front}date: '2026-01-01'\n---\n\nBody.\n", encoding="utf-8")


def test_a_sourced_vocabulary_names_the_document_defining_each_term(tmp_path) -> None:
    # LU-ADR-156: a vocabulary's terms read off a scheme's documents, one per document.
    (tmp_path / "luria.yaml").write_text(SOURCED, encoding="utf-8")
    _doc(tmp_path / "record/topics.d/TOPIC-001.md", "title: Ecology\nslug: ecology\nsummary: organisms and places\n")
    _doc(tmp_path / "record/topics.d/TOPIC-002.md", "title: Endosymbiosis\nslug: endosymbiosis\n")
    _doc(tmp_path / "record/notes.d/NOTE-001.md", "title: A note\ntags:\n- ecology\n")
    tags = describe(tmp_path)["schemes"]["NOTE"]["fields"]["tags"]
    assert tags["values"] == [
        {"value": "ecology", "label": "Ecology", "blurb": "organisms and places", "code": "TOPIC-001"},
        # A term whose document has no summary is described by its opening paragraph (LU-ADR-156 v3, luria 3.3.1).
        {"value": "endosymbiosis", "label": "Endosymbiosis", "blurb": "Body.", "code": "TOPIC-002"}]


def test_a_sourced_vocabulary_is_described_by_its_scheme(tmp_path) -> None:
    # The scheme is the vocabulary's one description: a `label` or `blurb` beside
    # `source` would be a second account of the same set, free to drift from it.
    (tmp_path / "luria.yaml").write_text(SOURCED, encoding="utf-8")
    _doc(tmp_path / "record/topics.d/TOPIC-001.md", "title: Ecology\nslug: ecology\n")
    tags = describe(tmp_path)["schemes"]["NOTE"]["fields"]["tags"]
    assert (tags["label"], tags["blurb"]) == ("Topics", "what an entry is about")


def test_a_declared_term_names_no_document() -> None:
    status = describe(MANTLE)["schemes"]["ADR"]["fields"]["status"]
    assert all("code" not in v for v in status["values"])


def test_mantles_decision_tags_are_sourced_from_its_tag_documents() -> None:
    tags = describe(MANTLE)["schemes"]["ADR"]["fields"]["tags"]
    assert tags["values"] and all(v["code"].startswith("TAG-") for v in tags["values"])
    assert tags["label"] == describe(MANTLE)["schemes"]["TAG"]["title"]
    assert tags["blurb"] == describe(MANTLE)["schemes"]["TAG"]["blurb"]


def test_generated_lists_what_luria_writes_as_its_templates_read_it() -> None:
    gen = describe(MANTLE)["generated"]
    assert set(gen) == {"schemes", "journals", "chains", "views", "paths"}
    adr = next(s for s in gen["schemes"] if s["prefix"] == "ADR")
    assert set(adr) == {"prefix", "title", "dir", "output", "render"}
    # luria 3.0 writes no scheme index (luria ADR-171): only a `render: document` scheme has an output.
    assert adr["output"] == "" and adr["render"] == ""
    dp = next(s for s in gen["schemes"] if s["prefix"] == "DP")
    assert (dp["output"], dp["render"]) == ("docs/design-principles.md", "document")
    assert set(gen["paths"]) == {"reports", "record", "configuration"}


def test_generated_is_the_given_records_not_the_current_one(tmp_path, monkeypatch) -> None:
    """record_meta runs from mantle's checkout over another record: what it lists is that record's."""
    (tmp_path / "luria.yaml").write_text("schemes:\n  NOTE:\n    dir: notes\n")
    (tmp_path / "notes").mkdir()
    monkeypatch.chdir(MANTLE)
    gen = describe(tmp_path)["generated"]
    assert [s["prefix"] for s in gen["schemes"]] == ["NOTE"]


def test_a_scheme_names_its_successor_field_index_and_directory() -> None:
    """What a value page links: the scheme's index, its documents' directory, and the field a retiring document
    names its successor in. luria 3.0 writes no index and names none, so a value page links the publication's
    own (views.yaml `files.adr-index`)."""
    adr = describe(MANTLE)["schemes"]["ADR"]
    assert adr["successor"] == "superseded_by"
    assert adr["index"] == ""
    assert adr["dir"] == "record/decisions.d"


def test_a_vocabulary_says_what_it_is_about_only_when_it_has_a_blurb() -> None:
    """luria's value page heads itself with the vocabulary's own label and blurb, its name in code when it has
    no label; a vocabulary with no blurb says nothing, so `about` is None."""
    fields = describe(MANTLE)["schemes"]["ADR"]["fields"]
    assert all("about" in f for f in fields.values())
    assert all(f["about"] is None or set(f["about"]) == {"label", "blurb"} for f in fields.values())


def test_an_index_scheme_says_what_its_index_is_written_from() -> None:
    """luria's index page: the stub, the axis first and then the other grouped fields, the status legend the
    scheme declares, and where a view writes each field's value pages."""
    adr = describe(MANTLE)["schemes"]["ADR"]
    assert adr["render"] == ""  # luria 3.0: the index is mantle's scheme-index binding, not a `render:` key
    assert adr["stub"] == ("record/decisions.d/README.stub"
                           if (MANTLE / "record/decisions.d/README.stub").exists() else "")
    assert adr["axis"] == "tags" and adr["grouped"][0] == "tags" and "status" in adr["grouped"]
    assert [r["value"] for r in adr["legend"]][:2] == ["Active", "Proposed"]
    assert all(set(r) == {"value", "label", "blurb"} for r in adr["legend"])
    assert isinstance(adr["value_pages"], dict)


def test_every_vocabulary_is_listed_by_name_with_its_terms(tmp_path) -> None:
    """What a composition per term (`each:`) is laid out over (ADR-026): every vocabulary, its terms in
    declared order, a sourced term with the document defining it."""
    (tmp_path / "luria.yaml").write_text(SOURCED, encoding="utf-8")
    _doc(tmp_path / "record/topics.d/TOPIC-001.md", "title: Ecology\nslug: ecology\n")
    vocabularies = describe(tmp_path)["vocabularies"]
    assert vocabularies["topics"] == [{"value": "ecology", "label": "Ecology", "blurb": "Body.", "code": "TOPIC-001"}]  # its opening paragraph
    assert vocabularies["statuses"] == [{"value": "Active", "label": "Active", "blurb": ""}]


def test_journals_are_described_as_a_book_layout_needs_them() -> None:
    """A journal's books are mantle's to write (`journal-book`): its title, blurb, period and where its entries
    and books live."""
    devlog = describe(MANTLE)["journals"]["devlog"]
    assert devlog["dir"] == "record/devlog.d" and devlog["output"] == "docs/devlog"
    assert devlog["granularity"] in {"year", "month", "day"}
    assert devlog["title"] and isinstance(devlog["blurb"], str)


def test_generated_reads_the_config_not_luria_s_view_record() -> None:
    """luria 3.1 has no `views` module (luria ADR-171), and no page path for the record description or the
    configuration reference (luria ADR-180): `generated` is read off the config, and names no path luria
    no longer writes. (Until luria 3.1 this was checked against luria 2.x's view record, which is gone.)"""
    generated = describe(MANTLE)["generated"]
    dp = [s for s in generated["schemes"] if s["prefix"] == "DP"]
    assert dp == [{"prefix": "DP", "title": "Design principles", "dir": "record/principles.d",
                   "output": "docs/design-principles.md", "render": "document"}]
    assert {s["prefix"] for s in generated["schemes"]} >= {"ADR", "DP", "SOP"}
    assert generated["journals"] == [{"name": "devlog", "title": "Development log", "output": "docs/devlog"}]
    assert generated["chains"] == [] and generated["views"] == []
    assert generated["paths"] == {"reports": "", "record": "", "configuration": ""}


def test_a_scheme_names_its_influence_field_and_output() -> None:
    """What a scheme read as one page needs: the field naming what shaped each document (none declared in
    mantle's record), and where luria wrote the page (its design principles, `render: document`)."""
    dp = describe(MANTLE)["schemes"]["DP"]
    assert dp["influence"] == ""
    assert dp["output"] == "docs/design-principles.md"
