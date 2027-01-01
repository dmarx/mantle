# mantle/affected.py
"""Which of views.yaml's bindings a change could alter, so a preview publishes only those (ADR-033).

    python -m mantle.affected --db build/record.sqlite --meta build/record-meta.json \\
        --views PATH/TO/record/views.yaml --root PATH/TO/record --base origin/main

prints the affected bindings as one comma list, ready for `publish.mjs --only`, and on stderr why each
is listed. The head is the export, record-meta and views.yaml given. `--base REF` takes the changed
paths from `git diff --name-only REF...HEAD` in `--root`, and the base's configuration from REF:
its views.yaml by `git show`, its record-meta from a scratch worktree, so a configuration edit selects
only the bindings whose slice of the publication it changes. `--changed FILE` gives the paths instead
(one per line, `-` for stdin); with no base configuration (`--base_views` and `--base_meta`, or
`--base`), a change to views.yaml or luria.yaml selects every binding, and says so.

What each binding reads is read_sets.py's static over-approximation: a binding listed that comes out
unchanged costs one regenerated file. Nothing affected is said, not printed as an empty success.
"""
from __future__ import annotations

import json
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

import fire
from loguru import logger
from omegaconf import OmegaConf

from mantle.publication import resolve_publication
from mantle.read_sets import ReadSet, read_sets

# The configuration a binding's slice is resolved from. A change to either is a slice change, where
# there is a base to compare with.
CONFIG = ("views.yaml", "luria.yaml")


def _scheme_of(path: str, dirs: dict[str, str]) -> str | None:
    """The scheme whose directory holds `path`: a document's, whether the head still has it or not."""
    return next((s for s, d in dirs.items() if d and path.startswith(d.rstrip("/") + "/")), None)


def _diff(base: dict, head: dict) -> list[str]:
    """The keys of a slice that differ, spelled as views.yaml would (`queries.NAME`, `tables.NAME`)."""
    out = []
    for key in sorted(set(base) | set(head)):
        a, b = base.get(key), head.get(key)
        if isinstance(a, dict) and isinstance(b, dict) and key in ("queries", "tables"):
            out += [f"{key}.{n}" for n in sorted(set(a) | set(b)) if a.get(n) != b.get(n)]
        elif a != b:
            out.append(key)
    return out


def affected(sets: dict[str, ReadSet], paths, dirs: dict[str, str],
             base: dict[str, ReadSet] | None = None, config=CONFIG) -> dict[str, list[str]]:
    """Each binding a change selects, with why, in views.yaml's order. `paths` are the changed files,
    relative to the record's root; `dirs` each scheme's directory; `base` the base's read sets, whose
    slices a head's are compared with, or None when there is no base configuration to compare."""
    paths = list(dict.fromkeys(paths))
    out: dict[str, list[str]] = {}
    changed_config = [p for p in paths if p in config]
    for name, rs in sets.items():
        why = []
        for p in paths:
            scheme = _scheme_of(p, dirs)
            if p in rs.paths:
                why.append(f"reads {p}")
            elif any(p.startswith(x) for x in rs.prefixes):
                why.append(f"reads {next(x for x in rs.prefixes if p.startswith(x))} ({p})")
            elif scheme and scheme in rs.schemes:
                why.append(f"reads {scheme}'s documents ({p})")
            elif scheme and rs.every_document:
                why.append(f"its SQL reads documents of every scheme ({p})")
            elif rs.every_path and p not in config:
                why.append(f"its SQL reads `citations`, which any file can change ({p})")
        if changed_config and base is None:
            why.append(f"{', '.join(changed_config)} changed, and there is no base configuration to compare its slice with")
        elif changed_config and name not in base:
            why.append("newly bound")
        elif changed_config and (keys := _diff(base[name].slice, rs.slice)):
            why.append(f"what it is laid out from changed: {', '.join(keys)}")
        if why:
            out[name] = why
    return out


def documents(db: str | Path) -> dict[str, dict]:
    """The export's documents, by code: path, scheme and frontmatter, all a read set needs of them."""
    con = sqlite3.connect(f"file:{Path(db).resolve()}?mode=ro", uri=True)
    try:
        rows = con.execute("SELECT code, scheme, path, frontmatter FROM documents").fetchall()
    finally:
        con.close()
    return {c: {"scheme": s, "path": p, "frontmatter": json.loads(fm or "{}")} for c, s, p, fm in rows}


def _sets(views: str | Path, meta: dict, docs: dict) -> dict[str, ReadSet]:
    spec = OmegaConf.to_container(OmegaConf.load(views))
    return read_sets(resolve_publication(spec, meta), docs, list(meta["schemes"]))


def _git(root: str, *args: str) -> str:
    return subprocess.run(["git", "-C", root, *args], capture_output=True, text=True, check=True).stdout


def _base_config(root: str, ref: str, views_rel: str, scratch: Path) -> tuple[Path, Path]:
    """REF's views.yaml and record-meta.json, written under `scratch`: record-meta from a detached
    worktree at REF (luria's loader reads the tree, a sourced vocabulary's documents included)."""
    from mantle import record_meta
    views = scratch / "base-views.yaml"
    views.write_text(_git(root, "show", f"{ref}:{views_rel}"), encoding="utf-8")
    tree, meta = scratch / "base", scratch / "base-meta.json"
    _git(root, "worktree", "add", "--detach", str(tree), ref)
    try:
        record_meta.main(root=str(tree), out=str(meta))
    finally:
        _git(root, "worktree", "remove", "--force", str(tree))
    return views, meta


def main(db: str, meta: str, views: str = "views.yaml", root: str = ".", base: str = "", changed: str = "",
         base_views: str = "", base_meta: str = "") -> None:
    head_meta = json.loads(Path(meta).read_text(encoding="utf-8"))
    docs = documents(db)
    rel = str(Path(views).resolve().relative_to(Path(root).resolve()))
    if changed:
        text = sys.stdin.read() if changed == "-" else Path(changed).read_text(encoding="utf-8")
        paths = [line.strip() for line in text.splitlines() if line.strip()]
    elif base:
        paths = _git(root, "diff", "--name-only", f"{base}...HEAD").split()
    else:
        raise ValueError("name what changed: --base REF, or --changed FILE (one path per line, `-` for stdin)")
    # A renamed views file is still the configuration.
    config = (rel, "luria.yaml")
    with tempfile.TemporaryDirectory() as scratch:
        if base and not (base_views and base_meta):
            base_views, base_meta = map(str, _base_config(root, base, rel, Path(scratch)))
        before = None
        if base_views and base_meta:
            before = _sets(base_views, json.loads(Path(base_meta).read_text(encoding="utf-8")), docs)
        head = _sets(views, head_meta, docs)
    dirs = {s: spec.get("dir", "") for s, spec in head_meta["schemes"].items()}
    out = affected(head, paths, dirs, before, config)
    logger.info(f"{len(paths)} changed path(s); {len(out)} of {len(head)} bindings affected")
    for name, why in out.items():
        logger.info(f"{name}: {'; '.join(why)}")
    if not out:
        logger.info("no binding reads what changed: there is nothing to preview")
    print(",".join(out))


if __name__ == "__main__":
    fire.Fire(main)
