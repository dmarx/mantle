# tests/test_docs_part.py
"""views.yaml `docs`: which documents are the site's documentation, its home, and where a page's
unpublished links are read; refused by name."""
import pytest

from mantle.docs_part import resolve_docs

RECORD = {"schemes": {"DOC": {}, "ADR": {}}}
PATHS = {"DOC-002": "record/docs.d/DOC-002.md", "DOC-001": "record/docs.d/DOC-001.md"}


def test_no_docs_is_none() -> None:
    assert resolve_docs({}, RECORD, {}) is None


def test_docs_carry_their_scheme_home_and_sources() -> None:
    spec = {"docs": {"scheme": "DOC", "home": "DOC-001", "source_url": "https://github.com/o/r/blob/HEAD/"}}
    assert resolve_docs(spec, RECORD, PATHS) == {
        "scheme": "DOC", "home": "DOC-001", "sourceUrl": "https://github.com/o/r/blob/HEAD/",
        "paths": {"DOC-001": "record/docs.d/DOC-001.md", "DOC-002": "record/docs.d/DOC-002.md"}}


@pytest.mark.parametrize("docs, message", [
    ({"scheme": "DOC", "home": "DOC-001", "nav": 1}, "`nav` is not a key"),
    ({"scheme": "NOPE", "home": "DOC-001"}, "scheme `NOPE`"),
    ({"scheme": "DOC", "home": "DOC-009"}, "home `DOC-009` is not a document of DOC"),
    ({"scheme": "DOC", "home": "DOC-001", "source_url": "github.com/o/r"}, "source_url"),
])
def test_refused_by_name(docs, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_docs({"docs": docs}, RECORD, PATHS)
