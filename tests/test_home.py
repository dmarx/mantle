# tests/test_home.py
"""views.yaml `home`: what the site opens on, and the file and images it publishes for that."""
import pytest

from mantle.home import resolve_home, write_home

PAGES = [{"name": "backlog"}, {"name": "line", "each": "lines", "terms": [{"value": "a b"}, {"value": "c"}]}]
BROWSE = {"kind": "route", "route": "/list"}


def home(root, given=None, docs=None):
    return resolve_home({} if given is None else {"home": given}, root, docs, PAGES, {"DOC-001"})


def test_it_is_the_readme_unless_the_site_has_docs(tmp_path) -> None:
    assert home(tmp_path) == BROWSE  # no README: there is nothing else to open on
    assert home("") == BROWSE
    (tmp_path / "Readme.md").write_text("# Hello")
    assert home(tmp_path) == {"kind": "file", "path": "Readme.md"}
    assert home(tmp_path, docs={"home": "DOC-001"}) == {"kind": "route", "route": "/docs"}
    assert home(tmp_path, "Readme.md", docs={"home": "DOC-001"}) == {"kind": "file", "path": "Readme.md"}


def test_it_can_be_a_file_a_page_a_document_or_browse(tmp_path) -> None:
    (tmp_path / "docs").mkdir()
    (tmp_path / "docs/start.md").write_text("# Start")
    assert home(tmp_path, "docs/start.md") == {"kind": "file", "path": "docs/start.md"}
    assert home(tmp_path, {"page": "backlog"}) == {"kind": "route", "route": "/page/backlog"}
    assert home(tmp_path, {"page": "line", "term": "a b"}) == {"kind": "route", "route": "/page/line/a%20b"}
    assert home(tmp_path, {"document": "DOC-001"}) == {"kind": "route", "route": "/doc/DOC-001"}
    assert home(tmp_path, "browse") == BROWSE


@pytest.mark.parametrize("given, message", [
    ("missing.md", "`missing.md` is no markdown file"), ("../outside.md", "is no markdown file"), ("code.py", "is no markdown file"),
    ({"page": "nope"}, "no page `nope` under `pages` \\(backlog, line\\)"), ({"page": "line"}, "name one as `term`"),
    ({"page": "line", "term": "d"}, "no term `d`"), ({"page": "backlog", "term": "a"}, "it takes none"),
    ({"document": "DOC-009"}, "no document has code `DOC-009`"), ({"doc": "DOC-001"}, "home is a markdown"), (True, "home is a markdown"),
])
def test_refused_by_name(tmp_path, given, message) -> None:
    root = tmp_path / "r"
    root.mkdir()
    (tmp_path / "outside.md").write_text("x")
    (root / "code.py").write_text("x")
    with pytest.raises(ValueError, match=message):
        home(root, given)


def test_a_file_is_published_with_the_repository_s_images_it_shows(tmp_path) -> None:
    root, out = tmp_path / "r", tmp_path / "data"
    (root / "docs/img").mkdir(parents=True)
    for path in ("docs/img/a.png", "docs/b c.svg", "docs/secret.txt"):
        (root / path).write_text(path)
    (tmp_path / "out.png").write_text("not the repository's")
    (root / "docs/start.md").write_text(
        '![A](img/a.png "t") ![B](b%20c.svg) <img width="4" src="img/a.png"> ![gone](no.png)\n'
        "![far](https://example.com/x.png) ![out](../../out.png) ![txt](secret.txt)")
    got = write_home({"kind": "file", "path": "docs/start.md"}, root, out)
    assert got == {"kind": "file", "path": "docs/start.md", "images": ["docs/img/a.png", "docs/b c.svg"]}
    assert sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file()) == [
        "home/docs/b c.svg", "home/docs/img/a.png", "home/docs/start.md"]
    assert write_home(BROWSE, root, out) == BROWSE and not (out / "home").exists()
