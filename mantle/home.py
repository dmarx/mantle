# mantle/home.py
"""views.yaml's `home`: what the site opens on (ADR-031).

    home: README.md              # a markdown file of the repository, by path
    home: {page: backlog}        # one of `pages`; `term` names one of a page per term
    home: {document: DOC-001}    # a document
    home: browse                 # the list of everything in the record

Without the key: the docs' home, on a site with docs (docs_part.py), else the
repository's README, else Browse. Whatever it opens on, Browse is `#/list`.

A file is published as it is written, with the images of the repository it
shows, under `data/home/` at the paths they have in the repository, so the
page reads its links as the repository does. A file, a page or a document
that isn't there is refused by name (DP-007).
"""
from __future__ import annotations

import re
import shutil
from pathlib import Path
from urllib.parse import quote, unquote

IMAGES = (re.compile(r"!\[[^\]]*\]\(\s*<?([^)\s>]+)"), re.compile(r"<img\b[^>]*?\ssrc\s*=\s*[\"']?([^\"'\s>]+)", re.I))
SHOWN = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".avif"}
BROWSE = {"kind": "route", "route": "/list"}


def _inside(root: Path, path: str) -> Path | None:
    """The file at `path` in the repository, or None when there is none or it is outside."""
    at = (root / path).resolve()
    return at if at.is_file() and at.is_relative_to(root.resolve()) else None


def _readme(root: Path) -> str | None:
    return next((p.name for p in sorted(root.iterdir()) if p.is_file() and p.name.lower() == "readme.md"), None)


def _page(given: dict, pages: list[dict]) -> str:
    page = next((p for p in pages if p["name"] == given["page"]), None)
    if page is None:
        raise ValueError(f"home: no page `{given['page']}` under `pages` ({', '.join(p['name'] for p in pages) or 'there are none'})")
    term, terms = given.get("term"), [t["value"] for t in page.get("terms", [])]
    if term is None and terms:
        raise ValueError(f"home: `{page['name']}` is a page per term, so name one as `term` ({', '.join(terms)})")
    if term is not None and term not in terms:
        raise ValueError(f"home: page `{page['name']}` has no term `{term}`" + (f" ({', '.join(terms)})" if terms else "; it takes none"))
    return "/".join(["/page", quote(page["name"], safe=""), *([quote(term, safe="")] if term else [])])


def resolve_home(spec: dict, root: str | Path | None, docs: dict | None, pages: list[dict], codes: set[str]) -> dict:
    """The manifest's `home`: `{kind: file, path}`, or `{kind: route, route}`, a route of the site."""
    given = spec.get("home")
    base = Path(root) if root else None
    if given is None:
        if docs:
            return {"kind": "route", "route": "/docs"}
        name = _readme(base) if base else None
        return {"kind": "file", "path": name} if name else BROWSE
    if given == "browse":
        return BROWSE
    if isinstance(given, str):
        if not (given.lower().endswith(".md") and base and _inside(base, given)):
            raise ValueError(f"home: `{given}` is no markdown file of the repository; name one by its path, or `browse`")
        return {"kind": "file", "path": Path(given).as_posix()}
    if isinstance(given, dict) and set(given) in ({"page"}, {"page", "term"}):
        return {"kind": "route", "route": _page(given, pages)}
    if isinstance(given, dict) and set(given) == {"document"}:
        if given["document"] not in codes:
            raise ValueError(f"home: no document has code `{given['document']}`")
        return {"kind": "route", "route": f"/doc/{quote(given['document'], safe='')}"}
    raise ValueError("home is a markdown file's path, {page: NAME}, {document: CODE} or browse")


def write_home(home: dict, root: str | Path, target: Path) -> dict:
    """Publish a `file` home and its images under `target`/home; returns `home` with the images published."""
    out = Path(target) / "home"
    if out.exists():
        shutil.rmtree(out)
    if home["kind"] != "file":
        return home
    base = Path(root)
    text = (base / home["path"]).read_text(encoding="utf-8")
    images = []
    for written in dict.fromkeys(m for found in IMAGES for m in found.findall(text)):
        if re.match(r"^(?:[a-z][\w+.-]*:|/|#)", written, re.I):
            continue
        at = _inside(base, str(Path(home["path"]).parent / unquote(re.split(r"[?#]", written)[0])))
        if at and at.suffix.lower() in SHOWN:
            images.append(at.relative_to(base.resolve()).as_posix())
    for path in [home["path"], *images]:
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(base / path, out / path)
    return {**home, "images": images}
