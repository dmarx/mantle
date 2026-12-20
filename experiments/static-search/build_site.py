# experiments/static-search/build_site.py
"""Build the search index a static site serves, from a luria export.

    python build_site.py --db nuc.db [--out web/data] [--clusters N] [--nprobe P]

blink-8M/256 section chunks (titles included), int8, grouped into
`clusters` k-means clusters (layout.py has the file format). The default
is one cluster: every query scores every chunk, and the page downloads
the whole index once per visit (README, "In the browser", for why). The files are
then read back, and the reference search (reference.py) runs every query
set over them, writing out/expected.json, the results the browser must
reproduce (web/check.mjs). It also writes out/corpus.json, from which
web/build-bm25.mjs builds the keyword index into the same directory.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import fire
import numpy as np
from loguru import logger

from corpus import chunks, edges_of, load
from encoder import StaticEncoder
from evaluate import MODELS, title_set
from fetch_models import MODELS as REVISIONS
from ivf import build
from layout import write
from reference import Reference
import write_corpus

MODEL = "minishlab/blink-8M"


def write_graph(target: Path, db: Path, docs: list, manifest: dict) -> None:
    """edges.bin: stated edges as uint32 (source, target) doc-index pairs; codes.json: codes and schemes by index."""
    at = {d.code: i for i, d in enumerate(docs)}
    edges = np.array([(at[a], at[b]) for a, b in edges_of(db) if a in at and b in at], dtype="<u4").reshape(-1, 2)
    (target / "edges.bin").write_bytes(edges.tobytes())
    schemes = sorted({d.scheme for d in docs})
    (target / "codes.json").write_text(json.dumps({"schemes": schemes, "codes": [d.code for d in docs],
                                                   "scheme": [schemes.index(d.scheme) for d in docs]}))
    manifest["edges"] = len(edges)
    (target / "manifest.json").write_text(json.dumps(manifest))


def main(db: str, out: str = "web/data", clusters: int = 1, nprobe: int = 1, seed: int = 20261220,
         expected: str = "out/expected.json") -> None:
    target = Path(out)
    if target.exists():
        shutil.rmtree(target)
    docs = load(Path(db))
    write_corpus.write(docs, Path(expected).parent, seed)  # for web/build-bm25.mjs, run after this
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
    write_graph(target, Path(db), docs, manifest)
    (target / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))
    sizes = {p.name: p.stat().st_size for p in target.iterdir() if p.is_file()}
    logger.info(f"files: {sizes}; {len(manifest['clusters'])} clusters")

    ref = Reference(target)
    para = [q for _, q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    titles = [q for _, q in title_set(docs, 100, seed)]
    queries = para + titles + ["", "[UNK]", "xqzzyqxqzzyq", "Ünïcödé émigré", "ADR-065"]
    cases = [{"q": q} for q in queries]
    # The options, each alone and together, on a few queries and docs.
    for q in para[:6]:
        cases += [{"q": q, "page": 3}, {"q": q, "page": 1442}, {"q": q, "scheme": "CLAIM"}, {"q": q, "boost": 0.3},
                  {"q": q, "near": "ADR-065", "hops": 2}, {"q": q, "scheme": "LIT", "boost": 0.3, "page": 2}]
    for code in ["ADR-065", "LIT-1676", "THEORY-1458", "CLAIM-830"]:
        cases += [{"like": code}, {"like": code, "page": 2}, {"like": code, "near": code, "hops": 1}, {"like": code, "boost": 0.3}]
    Path(expected).parent.mkdir(parents=True, exist_ok=True)
    Path(expected).write_text(json.dumps([{"options": c, **ref.search(**c)} for c in cases], ensure_ascii=False) + "\n")
    logger.info(f"{len(cases)} expected searches -> {expected}")


if __name__ == "__main__":
    fire.Fire(main)
