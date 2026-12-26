# tests/test_reference_vectors.py
"""luria's linker against the shared reference vectors (tests/references.test.js holds mantle's
rebase to the same ones): the cases are the rule `luria lint` judges a written file by, so a case
luria stops agreeing with is a vector to correct, not a mantle bug to chase."""

import json
import re
from pathlib import Path

import pytest
from luria import config, doc_refs

VECTORS = json.loads((Path(__file__).parent / "reference-vectors.json").read_text(encoding="utf-8"))["cases"]
LINKED = re.compile(r"\[([A-Z][A-Z0-9]*-\d+)\]\(")


@pytest.fixture
def record(tmp_path, monkeypatch):
    """A record where ADR-013 and DP-001 name documents, beside the file the text is in."""
    (tmp_path / "luria.yaml").write_text(
        "schemes:\n  ADR:\n    dir: record/decisions.d\n  DP:\n    dir: record/principles.d\n", encoding="utf-8")
    for code, sub in (("ADR-013", "decisions.d"), ("DP-001", "principles.d")):
        (tmp_path / "record" / sub).mkdir(parents=True)
        (tmp_path / "record" / sub / f"{code}.md").write_text(
            f"---\nnumber: {int(code.split('-')[1])}\nstatus: Active\ntitle: {code}\ndate: '2026-12-26'\n---\n\n# {code}\n",
            encoding="utf-8")
    monkeypatch.setenv("LURIA_ROOT", str(tmp_path))
    config.reset()
    yield tmp_path / "x.md"
    config.reset()


@pytest.mark.parametrize("case", VECTORS, ids=[c["text"] for c in VECTORS])
def test_luria_links_what_the_vectors_say(record, case) -> None:
    # A link already written stays a link; the rest are what `link --fix` adds.
    out, _ = doc_refs.linkify(case["text"], record)
    assert LINKED.findall(out) == case["links"]
