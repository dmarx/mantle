# experiments/static-search/write_corpus.py
"""The cleaned text the BM25 build (web/build-bm25.mjs) indexes, and the evaluation sets.

    python write_corpus.py --db nuc.db [--out out]

Writes out/corpus.json: [{code, scheme, title, body}] in doc-index order
(the order of web/data/codes.json), where body is the summary and the
cleaned body (corpus.py). Cleaning is build-only, so it stays here; turning
text into terms is the browser's code (web/src/core/bm25.js), run in Node.
Also out/title-set.json, the 600 titles evaluate.py samples, for
web/evaluate-bm25.mjs.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from loguru import logger

from corpus import Doc, load
from evaluate import title_set


def write(docs: list[Doc], out: Path, seed: int = 20261220, n_titles: int = 600) -> None:
    out.mkdir(parents=True, exist_ok=True)
    rows = [{"code": d.code, "scheme": d.scheme, "title": d.title, "body": f"{d.summary}\n{d.text}".strip()} for d in docs]
    (out / "corpus.json").write_text(json.dumps(rows, ensure_ascii=False))
    (out / "title-set.json").write_text(json.dumps(title_set(docs, n_titles, seed), ensure_ascii=False))
    logger.info(f"{len(rows)} docs -> {out / 'corpus.json'}")


def main(db: str, out: str = "out") -> None:
    write(load(Path(db)), Path(out))


if __name__ == "__main__":
    fire.Fire(main)
