# experiments/static-search/write_corpus.py
"""The evaluation sets, and the corpus BM25 indexes, for the harnesses here.

    python write_corpus.py --db nuc.db [--out out]

Writes out/corpus.json (as mantle/search/index.py writes it for the site:
the cleaned text in doc-index order) and out/title-set.json, the 600
titles evaluate.py samples, for web/evaluate-bm25.mjs and expected.py.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from loguru import logger

from evaluate import title_set
from mantle.search.corpus import Doc, load
from mantle.search.index import write_corpus


def write(docs: list[Doc], out: Path, seed: int = 20261220, n_titles: int = 600) -> None:
    write_corpus(docs, out / "corpus.json")
    (out / "title-set.json").write_text(json.dumps(title_set(docs, n_titles, seed), ensure_ascii=False))
    logger.info(f"{n_titles} titles -> {out / 'title-set.json'}")


def main(db: str, out: str = "out") -> None:
    write(load(Path(db)), Path(out))


if __name__ == "__main__":
    fire.Fire(main)
