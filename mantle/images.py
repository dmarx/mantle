# mantle/images.py
"""The repository's images that the site's texts show, published with it (ADR-031).

A text is read where it is kept, so an image is found from the file that shows
it: a document's body, a manuscript's chapter, the front page's file. Each is
copied to `data/images/` at the path it has in the repository, and the
manifest's `images` lists them. One that is on another site, outside the
repository or no image is left out, and the page shows its alternative text.
"""
from __future__ import annotations

import re
import shutil
from collections.abc import Iterable
from pathlib import Path
from urllib.parse import unquote

WRITTEN = (re.compile(r"!\[[^\]]*\]\(\s*(?:<([^>\n]+)>|([^)\s]+))"),
           re.compile(r"<img\b[^>]*?\ssrc\s*=\s*(?:[\"']([^\"']+)[\"']|([^\"'\s>]+))", re.I))
ELSEWHERE = re.compile(r"^(?:[a-z][\w+.-]*:|/|#)", re.I)
SHOWN = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif"}


def shown_images(texts: Iterable[tuple[str, str]], root: Path) -> list[str]:
    """The images of the repository at `root` that `texts`, (path, text) pairs, show: their paths, sorted."""
    base = root.resolve()
    found = set()
    for path, text in texts:
        if "![" not in text and "<img" not in text.lower():
            continue
        for written in (a or b for pattern in WRITTEN for a, b in pattern.findall(text)):
            if ELSEWHERE.match(written):
                continue
            at = (base / Path(path).parent / unquote(re.split(r"[?#]", written)[0])).resolve()
            if at.suffix.lower() in SHOWN and at.is_relative_to(base) and at.is_file():
                found.add(at.relative_to(base).as_posix())
    return sorted(found)


def chapter_texts(spec: dict, root: Path) -> list[tuple[str, str]]:
    """The manuscripts' chapters (manuscripts.py, which refuses a `dir` that is wrong), as (path, text)."""
    folder = (spec.get("manuscripts") or {}).get("dir")
    if not folder:
        return []
    return [(p.relative_to(root).as_posix(), p.read_text(encoding="utf-8")) for p in sorted((root / folder).glob("*/[0-9]*.md"))]


def write_images(texts: Iterable[tuple[str, str]], root: str | Path | None, target: Path) -> list[str]:
    """Publish the images `texts` show under `target`/images; returns their paths."""
    out = Path(target) / "images"
    if out.exists():
        shutil.rmtree(out)
    if not root:
        return []
    images = shown_images(texts, Path(root))
    for path in images:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(Path(root) / path, out / path)
    return images
