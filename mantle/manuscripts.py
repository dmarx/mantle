# mantle/manuscripts.py
"""views.yaml's `manuscripts`: works written from the record, published beside
it, and where each document is cited in them (ADR-023).

    manuscripts:
      dir: scratch/manuscripts   # one folder per work, under the record's root
      field: works               # optional: the vocabulary field whose values the folders are
      graph: true                # optional: a graph on each chapter, of what it cites (neighbourhood.py)

A work is a folder of `dir`; its chapters are the markdown files directly in
it whose names begin with a digit (`00-overview.md`), in name order. Anything
else there (a README, reviews, an `analysis/` folder) is the work's working
material and stays unpublished. A chapter's title is its first `# ` heading,
else its file name. With `field`, each folder must be a value of that field's
vocabulary, which gives the work its label and blurb; a folder that is none
is refused by name (DP-007). A folder with no chapter yet publishes nothing.

A document is cited in a chapter wherever its code is written, the same codes
a body links: a code of one of the record's schemes, not part of another
record's (`NU-ADR-1`), that is a document. Link targets are not text, so a
linked code counts once. Written:

- `manuscripts/<work>/<chapter>.md`: each chapter, as the page renders a body;
- `data/manuscripts.json`: the works, their chapters, and `citedShards`;
- `data/cited/<k>.json`: for the documents of document shard k
  (`fnv1a(code) % documentShards`, as make_data shards them), where each is
  cited: `{code: [[work, chapter, mentions], ...]}`, in reading order.

    python -m mantle.manuscripts --root RECORD --views views.yaml --meta record-meta.json \\
        --db record.sqlite --out site
"""
from __future__ import annotations

import json
import re
import shutil
import sqlite3
from pathlib import Path

import fire
from loguru import logger
from omegaconf import OmegaConf

from mantle.make_data import fnv1a

KEYS = ("dir", "field", "graph")  # `graph` is neighbourhood.py's
CHAPTER = re.compile(r"^\d.*\.md$")
LINK_TARGET = re.compile(r"\]\([^)]*\)")


def _vocabulary(meta: dict, field: str) -> dict[str, dict] | None:
    """The values of `field`'s vocabulary, from whichever schemes declare it."""
    values = {}
    for scheme in meta["schemes"].values():
        for v in (scheme["fields"].get(field) or {}).get("values", ()):
            values.setdefault(v["value"], v)
    return values if any(field in s["fields"] for s in meta["schemes"].values()) else None


def _title(text: str, slug: str) -> str:
    return next((line[2:].strip() for line in text.splitlines() if line.startswith("# ")), slug)


def collect(root: Path, config: dict | None, meta: dict, codes: set[str]) -> tuple[dict, dict[str, list]]:
    """The works and their chapters, and where each document is cited."""
    if config is None:
        return {"field": None, "dir": "", "works": []}, {}
    if not isinstance(config, dict) or not config.get("dir"):
        raise ValueError("views.yaml: manuscripts needs a `dir`, the folder holding one folder per work")
    if stray := sorted(set(config) - set(KEYS)):
        raise ValueError(f"views.yaml: `{stray[0]}` is not a manuscripts key ({', '.join(KEYS)})")
    base = Path(root) / config["dir"]
    if not base.is_dir():
        raise ValueError(f"views.yaml: manuscripts.dir `{config['dir']}` is no folder of the record")
    field = config.get("field")
    vocab = _vocabulary(meta, field) if field else {}
    if field and vocab is None:
        raise ValueError(f"views.yaml: manuscripts.field `{field}` is no vocabulary field of any scheme")
    names = "|".join(re.escape(p) for p in meta["schemes"])
    code = re.compile(rf"(?<![\w-])((?:{names})-\d+)(?![\w-])")
    works, cited = [], {}
    for folder in sorted(p for p in base.iterdir() if p.is_dir()):
        chapters = sorted(p for p in folder.iterdir() if p.is_file() and CHAPTER.match(p.name))
        if not chapters:
            continue
        if field and folder.name not in vocab:
            raise ValueError(f"views.yaml: manuscripts folder `{folder.name}` is no value of `{field}` "
                             f"({', '.join(sorted(vocab))})")
        term = vocab.get(folder.name, {})
        entry = {"work": folder.name, "label": term.get("label") or folder.name, "blurb": term.get("blurb", ""), "chapters": []}
        for path in chapters:
            text, slug = path.read_text(encoding="utf-8"), path.stem
            entry["chapters"].append({"slug": slug, "title": _title(text, slug), "words": len(text.split())})
            counts: dict[str, int] = {}
            for m in code.finditer(LINK_TARGET.sub("]", text)):
                if m.group(1) in codes:
                    counts[m.group(1)] = counts.get(m.group(1), 0) + 1
            for c, n in counts.items():
                cited.setdefault(c, []).append([folder.name, slug, n])
        works.append(entry)
    return {"field": field, "dir": Path(config["dir"]).as_posix(), "works": works}, cited


def write(root: Path, out: Path, config: dict | None, index: dict, cited: dict[str, list], shards: int) -> None:
    """The chapters, the index, and one citation shard per document shard (none without works)."""
    out = Path(out)
    for work in index["works"]:
        dest = out / "manuscripts" / work["work"]
        dest.mkdir(parents=True, exist_ok=True)
        for ch in work["chapters"]:
            shutil.copyfile(Path(root) / config["dir"] / work["work"] / f"{ch['slug']}.md", dest / f"{ch['slug']}.md")
    data = out / "data"
    data.mkdir(parents=True, exist_ok=True)
    n = shards if index["works"] else 0
    (data / "manuscripts.json").write_text(json.dumps({**index, "citedShards": n}, ensure_ascii=False))
    if n:
        parts: list[dict] = [{} for _ in range(n)]
        for c, where in cited.items():
            parts[fnv1a(c) % n][c] = where
        (data / "cited").mkdir(exist_ok=True)
        for k, part in enumerate(parts):
            (data / "cited" / f"{k}.json").write_text(json.dumps(part, ensure_ascii=False))


def main(root: str, views: str, meta: str, db: str, out: str = "site") -> None:
    config = (OmegaConf.to_container(OmegaConf.load(views)) or {}) if Path(views).exists() else {}
    record = json.loads(Path(meta).read_text())
    with sqlite3.connect(db) as con:
        codes = {r[0] for r in con.execute("SELECT code FROM documents")}
    shards = json.loads((Path(out) / "data" / "manifest.json").read_text())["documentShards"]
    index, cited = collect(Path(root), config.get("manuscripts"), record, codes)
    write(Path(root), Path(out), config.get("manuscripts"), index, cited, shards)
    chapters = sum(len(w["chapters"]) for w in index["works"])
    logger.info(f"manuscripts: {len(index['works'])} work(s), {chapters} chapter(s); "
                f"{len(cited)} document(s) cited, {sum(len(v) for v in cited.values())} chapter citation(s)")


if __name__ == "__main__":
    fire.Fire(main)
