# tests/test_images.py
"""The repository's images the site's texts show (mantle/images.py)."""
from pathlib import Path

from mantle.images import chapter_texts, shown_images, write_images


def repository(tmp_path: Path) -> Path:
    root = tmp_path / "repo"
    for name in ("static/a b.png", "static/logo.svg", "record/d/one.jpg", "notes.txt"):
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(name)
    (tmp_path / "secret.png").write_text("x")
    return root


def test_an_image_is_found_from_the_file_that_shows_it(tmp_path):
    root = repository(tmp_path)
    texts = [("record/d/ADR-001.md", "![one](one.jpg) ![sp](<../../static/a b.png>) ![sp](../../static/a%20b.png)"),
             ("README.md", '<div>\n<img width="4" src="static/logo.svg?raw=true">\n</div>')]
    assert shown_images(texts, root) == ["record/d/one.jpg", "static/a b.png", "static/logo.svg"]


def test_what_is_elsewhere_missing_or_no_image_is_left_out(tmp_path):
    root = repository(tmp_path)
    text = "![a](https://x.example/a.png) ![b](/etc/x.png) ![c](../secret.png) ![d](gone.png) ![e](notes.txt)"
    assert shown_images([("README.md", text)], root) == []


def test_images_are_published_at_their_paths_and_old_ones_go(tmp_path):
    root, target = repository(tmp_path), tmp_path / "data"
    assert write_images([("README.md", "![l](static/logo.svg)")], root, target) == ["static/logo.svg"]
    assert (target / "images/static/logo.svg").read_text() == "static/logo.svg"
    assert write_images([], root, target) == [] and not (target / "images").exists()
    assert write_images([("README.md", "![l](static/logo.svg)")], None, target) == []


def test_a_manuscripts_chapters_are_read(tmp_path):
    root = repository(tmp_path)
    (root / "ms/work").mkdir(parents=True)
    (root / "ms/work/01-a.md").write_text("![x](x.png)")
    (root / "ms/work/notes.md").write_text("no")
    assert chapter_texts({"manuscripts": {"dir": "ms"}}, root) == [("ms/work/01-a.md", "![x](x.png)")]
    assert chapter_texts({}, root) == []
