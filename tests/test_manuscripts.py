# tests/test_manuscripts.py
"""views.yaml's `manuscripts`: a work's chapters, published beside the record,
and where each document is cited in them (ADR-023)."""
import json
from pathlib import Path

import pytest

from mantle.make_data import fnv1a
from mantle.manuscripts import collect, write

META = {"schemes": {
    "CLAIM": {"title": "Claims", "blurb": "", "plain": {}, "fields": {
        "works": {"label": "Works", "many": True, "values": [
            {"value": "alpha", "label": "The Alpha Paper", "blurb": "a first paper"},
            {"value": "beta", "label": "Beta", "blurb": ""}]}}},
    "ADR": {"title": "Decisions", "blurb": "", "plain": {}, "fields": {}},
}}
CODES = {"CLAIM-1", "CLAIM-2", "ADR-7"}


def record(tmp_path: Path) -> Path:
    alpha = tmp_path / "scratch" / "ms" / "alpha"
    alpha.mkdir(parents=True)
    (alpha / "01-start.md").write_text("# Where it starts\n\nCLAIM-1 and [CLAIM-1](../../record/claims.d/CLAIM-1.md), "
                                       "then ADR-7. NU-CLAIM-1 is another record's, CLAIM-99 no document.\n")
    (alpha / "02-on.md").write_text("No heading here, but CLAIM-2 twice: CLAIM-2.\n")
    (alpha / "README.md").write_text("# Not a chapter\n\nCLAIM-1\n")
    (alpha / "REVIEW-2026.md").write_text("CLAIM-1\n")
    (alpha / "analysis").mkdir()
    (alpha / "analysis" / "01-notes.md").write_text("CLAIM-1\n")
    (tmp_path / "scratch" / "ms" / "beta").mkdir()  # no chapters yet
    return tmp_path


def test_a_work_is_its_folder_and_its_chapters_the_numbered_files_in_it(tmp_path: Path) -> None:
    index, _ = collect(record(tmp_path), {"dir": "scratch/ms", "field": "works"}, META, CODES)
    assert index["field"] == "works" and index["dir"] == "scratch/ms"
    [alpha] = index["works"]  # beta has no chapter yet, so nothing to publish
    assert (alpha["work"], alpha["label"], alpha["blurb"]) == ("alpha", "The Alpha Paper", "a first paper")
    assert [(c["slug"], c["title"]) for c in alpha["chapters"]] == [("01-start", "Where it starts"), ("02-on", "02-on")]


def test_a_document_is_cited_where_its_code_is_written_counted_once_per_mention(tmp_path: Path) -> None:
    _, cited = collect(record(tmp_path), {"dir": "scratch/ms", "field": "works"}, META, CODES)
    assert cited == {"CLAIM-1": [["alpha", "01-start", 2]], "ADR-7": [["alpha", "01-start", 1]],
                     "CLAIM-2": [["alpha", "02-on", 2]]}


def test_without_a_field_a_work_is_named_by_its_folder(tmp_path: Path) -> None:
    index, _ = collect(record(tmp_path), {"dir": "scratch/ms"}, META, CODES)
    assert (index["field"], index["works"][0]["label"]) == (None, "alpha")


@pytest.mark.parametrize("config, message", [
    ({"dir": "scratch/nope"}, "manuscripts.dir `scratch/nope` is no folder of the record"),
    ({}, "manuscripts needs a `dir`"),
    ({"dir": "scratch/ms", "fields": "works"}, r"`fields` is not a manuscripts key \(dir, field, graph\)"),
    ({"dir": "scratch/ms", "field": "tags"}, "manuscripts.field `tags` is no vocabulary field of any scheme"),
])
def test_a_wrong_configuration_is_refused_by_name(tmp_path: Path, config: dict, message: str) -> None:
    with pytest.raises(ValueError, match=message):
        collect(record(tmp_path), config, META, CODES)


def test_a_folder_that_is_no_value_of_the_field_is_refused(tmp_path: Path) -> None:
    root = record(tmp_path)
    (root / "scratch" / "ms" / "gamma").mkdir()
    (root / "scratch" / "ms" / "gamma" / "01-x.md").write_text("x\n")
    with pytest.raises(ValueError, match="folder `gamma` is no value of `works`"):
        collect(root, {"dir": "scratch/ms", "field": "works"}, META, CODES)


def test_written_chapters_index_and_a_citation_shard_for_every_document_shard(tmp_path: Path) -> None:
    root, out = record(tmp_path), tmp_path / "site"
    index, cited = collect(root, {"dir": "scratch/ms", "field": "works"}, META, CODES)
    write(root, out, {"dir": "scratch/ms"}, index, cited, shards=3)
    assert (out / "manuscripts" / "alpha" / "01-start.md").read_text().startswith("# Where it starts")
    assert json.loads((out / "data" / "manuscripts.json").read_text())["citedShards"] == 3
    shards = [json.loads((out / "data" / "cited" / f"{k}.json").read_text()) for k in range(3)]
    assert shards[fnv1a("CLAIM-1") % 3]["CLAIM-1"] == [["alpha", "01-start", 2]]
    assert sum(len(s) for s in shards) == 3


def test_no_manuscripts_key_writes_an_empty_index_and_no_shards(tmp_path: Path) -> None:
    root, out = record(tmp_path), tmp_path / "site"
    index, cited = collect(root, None, META, CODES)
    write(root, out, None, index, cited, shards=3)
    assert json.loads((out / "data" / "manuscripts.json").read_text()) == {"field": None, "dir": "", "works": [], "citedShards": 0}
    assert not (out / "data" / "cited").exists()
