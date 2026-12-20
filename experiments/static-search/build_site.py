# experiments/static-search/build_site.py
"""Build the search index a static site serves, from a luria export.

    python build_site.py --db nuc.db [--out web/data] [--clusters N] [--nprobe P]

blink-8M/256 section chunks (titles included), int8, grouped into
`clusters` k-means clusters (layout.py has the file format). The default
is one cluster: every query scores every chunk, and the page downloads
the whole index once per visit (README, "In the browser", for why). The files are
then read back, and the reference search (reference.py) runs every query
set over them, writing out/expected.json, the results the browser must
reproduce (web/check.mjs).
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import fire
import numpy as np
from loguru import logger

from corpus import chunks, load
from encoder import StaticEncoder
from evaluate import MODELS, title_set
from fetch_models import MODELS as REVISIONS
from ivf import build
from layout import write
from reference import Reference

MODEL = "minishlab/blink-8M"


def main(db: str, out: str = "web/data", clusters: int = 1, nprobe: int = 1, seed: int = 20261220,
         expected: str = "out/expected.json") -> None:
    target = Path(out)
    if target.exists():
        shutil.rmtree(target)
    docs = load(Path(db))
    codes = [d.code for d in docs]
    at = {c: i for i, c in enumerate(codes)}
    path = MODELS / MODEL.replace("/", "__")
    enc = StaticEncoder.load(path, drop_unk=True)
    texts, owners = chunks(docs, "section", with_title=True)
    logger.info(f"{len(texts)} chunks of {len(docs)} docs")
    index = build(enc.encode(texts), np.array([at[c] for c in owners]), clusters, seed=seed)
    model = json.loads((path / "tokenizer.json").read_text())["model"]
    vocab = [None] * len(model["vocab"])
    for token, i in model["vocab"].items():
        vocab[i] = token
    meta = {"model": MODEL, "revision": REVISIONS[MODEL], "nprobe": nprobe,
            "tokenizer": {"unk": model["unk_token"], "unkId": model["vocab"][model["unk_token"]],
                          "prefix": model["continuing_subword_prefix"], "maxChars": model["max_input_chars_per_word"]}}
    manifest = write(target, index, enc.table, [(d.code, d.title) for d in docs], meta)
    (target / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))
    sizes = {p.name: p.stat().st_size for p in target.iterdir() if p.is_file()}
    logger.info(f"files: {sizes}; {len(manifest['clusters'])} clusters")

    ref = Reference(target)
    para = [q for _, q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    titles = [q for _, q in title_set(docs, 100, seed)]
    queries = para + titles + ["", "[UNK]", "xqzzyqxqzzyq", "Ünïcödé émigré", "ADR-065"]
    Path(expected).parent.mkdir(parents=True, exist_ok=True)
    Path(expected).write_text(json.dumps([{"query": q, **ref.search(q)} for q in queries], ensure_ascii=False) + "\n")
    logger.info(f"{len(queries)} expected searches -> {expected}")


if __name__ == "__main__":
    fire.Fire(main)
