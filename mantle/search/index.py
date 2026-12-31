# mantle/search/index.py
"""Build the search index a site serves, from a `luria export` database.

    python -m mantle.search.index --db build/record.sqlite [--out site/search] [--corpus build/corpus.json]
        [--views views.yaml --meta build/record-meta.json]

Each document is read as its title, the fields views.yaml's `search` names
(summary without it, ADR-021), and its body.

blink-8M/256 section chunks (titles included), int8, grouped into
`clusters` k-means clusters (layout.py has the file format). The default
is one cluster: every query scores every chunk, and the page downloads
the whole index once per visit (experiments/static-search/README.md, "In
the browser", for why). It also writes `corpus`, the cleaned text in the
index's document order, from which scripts/build-bm25.mjs builds the
keyword index into the same directory. The model is fetched first
(models.py) if it is not already in `models`.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import duckdb
import fire
import numpy as np
from loguru import logger
from omegaconf import OmegaConf

from mantle.search.corpus import Doc, chunks, edges_of, load
from mantle.search.filters import write_filters
from mantle.search_fields import DEFAULT, FILTERS, resolve_filters, resolve_search, resolve_synthesis
from mantle.search.encoder import StaticEncoder
from mantle.search.ivf import build
from mantle.search.layout import write
from mantle.search.models import MODEL, MODELS_DIR, REVISIONS, fetch, model_dir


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


def write_corpus(docs: list[Doc], path: Path) -> None:
    """The cleaned text BM25 indexes, in doc-index order (the order of codes.json): [{code, scheme, title, body}]."""
    path.parent.mkdir(parents=True, exist_ok=True)
    rows = [{"code": d.code, "scheme": d.scheme, "title": d.title, "body": f"{d.lead}\n{d.text}".strip()} for d in docs]
    path.write_text(json.dumps(rows, ensure_ascii=False))
    logger.info(f"{len(rows)} docs -> {path}")


def search_fields(db: Path, views: str | None, meta: str | None) -> tuple[list[str], list[str], dict | None, dict]:
    """The fields read, the fields filtered by, what summaries read (None: not offered), and the record's schemes."""
    if views is None:
        return list(DEFAULT), list(FILTERS), None, {"schemes": {}}
    if meta is None:
        raise ValueError("--views needs --meta: a search field is checked against the record's schemes")
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{db.resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    carried = {f for (f,) in con.execute("SELECT DISTINCT field FROM s.fields").fetchall()}
    config = OmegaConf.to_container(OmegaConf.load(views)) or {}
    record = json.loads(Path(meta).read_text(encoding="utf-8"))
    return resolve_search(config, record, carried), resolve_filters(config, record, carried), resolve_synthesis(config, record, carried), record


def main(db: str, out: str = "site/search", corpus: str = "build/corpus.json", models: str = str(MODELS_DIR),
         clusters: int = 1, nprobe: int = 1, seed: int = 20261220,
         views: str | None = None, meta: str | None = None) -> None:
    """With `views` and `meta` (record-meta.json), the fields read come from views.yaml's
    `search` (ADR-021), checked against the record; without them, `summary`."""
    target = Path(out)
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    fields, filters, synthesis, record = search_fields(Path(db), views, meta)
    logger.info(f"search reads title, {', '.join(fields) + ', ' if fields else ''}body")
    docs = load(Path(db), fields)
    write_corpus(docs, Path(corpus))  # for scripts/build-bm25.mjs, run after this
    codes = [d.code for d in docs]
    at = {c: i for i, c in enumerate(codes)}
    path = model_dir(MODEL, Path(models))
    if not (path / "tokenizer.json").exists():
        fetch(only=MODEL, out=models)
    enc = StaticEncoder.load(path, drop_unk=True)
    texts, owners = chunks(docs, "section", with_title=True)
    logger.info(f"{len(texts)} chunks of {len(docs)} docs")
    index = build(enc.encode(texts), np.array([at[c] for c in owners]), clusters, seed=seed)
    model = json.loads((path / "tokenizer.json").read_text())["model"]
    vocab = [None] * len(model["vocab"])
    for token, i in model["vocab"].items():
        vocab[i] = token
    info = {"model": MODEL, "fields": fields, "revision": REVISIONS[MODEL], "nprobe": nprobe,
            "tokenizer": {"unk": model["unk_token"], "unkId": model["vocab"][model["unk_token"]],
                          "prefix": model["continuing_subword_prefix"], "maxChars": model["max_input_chars_per_word"]}}
    manifest = write(target, index, enc.table, [(d.code, d.title) for d in docs], info)
    manifest["filters"] = write_filters(target, Path(db), [(d.code, d.scheme) for d in docs], filters, record)
    if synthesis:
        manifest["synthesis"] = synthesis
    write_graph(target, Path(db), docs, manifest)
    (target / "vocab.json").write_text(json.dumps(vocab, ensure_ascii=False))
    sizes = {p.name: p.stat().st_size for p in target.iterdir() if p.is_file()}
    logger.info(f"files: {sizes}; {len(manifest['clusters'])} clusters")


if __name__ == "__main__":
    fire.Fire(main)
