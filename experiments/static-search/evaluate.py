# experiments/static-search/evaluate.py
"""Compare static embedding models with BM25 on a luria export.

    python evaluate.py --db nuc.db [--out out]

Two known-item query sets; a query scores by where its one target document
ranks (a document's score is its best chunk's):
- `paraphrase`: queries.json, written to describe a document in words other
  than its title's; searched against chunks with titles.
- `title`: 600 sampled titles, searched against chunks with every title left
  out; documents whose body contains their own title verbatim are not
  sampled (a LIT body opens with its citation), so a title is a description,
  not a quotation.

Writes out/metrics.json, out/ranks.json and out/report.md.
"""

from __future__ import annotations

import json
import random
import time
from dataclasses import dataclass
from pathlib import Path

import bm25s
import fire
import numpy as np
import Stemmer
from loguru import logger

from mantle.search.corpus import Doc, chunks, load
from mantle.search.encoder import StaticEncoder
from mantle.search.models import MODELS_DIR as MODELS


@dataclass(frozen=True)
class Method:
    name: str
    model: str | None = None  # None: BM25
    drop_unk: bool = True
    dims: int | None = None
    precision: str = "f32"  # f32, int8, bin (chunk vectors; the query stays float)


METHODS = [
    Method("bm25"),
    Method("blink-8M/256", "minishlab__blink-8M"),
    Method("blink-8M/256/int8", "minishlab__blink-8M", precision="int8"),
    Method("blink-8M/256/bin", "minishlab__blink-8M", precision="bin"),
    Method("potion-retrieval-32M/512", "minishlab__potion-retrieval-32M"),
    Method("potion-retrieval-32M/256", "minishlab__potion-retrieval-32M", dims=256),
    Method("lattice-retrieval/1024", "erikkaum__lattice-retrieval", drop_unk=False),
    Method("lattice-retrieval/256", "erikkaum__lattice-retrieval", drop_unk=False, dims=256),
    Method("lattice-retrieval/256/bin", "erikkaum__lattice-retrieval", drop_unk=False, dims=256, precision="bin"),
]
# Reciprocal rank fusion of BM25 with a static model: each document scores
# sum(1 / (RRF_K + rank)) over the two rankings (top DEPTH of each).
HYBRIDS = [("bm25+blink-8M/256", "blink-8M/256"), ("bm25+lattice-retrieval/256", "lattice-retrieval/256")]
RRF_K = 60
DEPTH = 100


def quantize(v: np.ndarray, precision: str) -> np.ndarray:
    """Chunk vectors as an index would store them, returned dequantized for scoring."""
    if precision == "f32":
        return v
    if precision == "int8":
        scale = np.abs(v).max(axis=0, keepdims=True) / 127  # per dimension
        scale[scale == 0] = 1
        return np.round(v / scale).astype(np.int8).astype(np.float32) * scale
    if precision == "bin":
        return np.where(v > 0, 1.0, -1.0).astype(np.float32)  # scored against the float query
    raise ValueError(f"precision `{precision}` is not f32, int8 or bin")


def bytes_per_vector(dims: int, precision: str) -> float:
    return {"f32": dims * 4, "int8": dims, "bin": dims / 8}[precision]


class Ranker:
    """Doc codes ranked for a query, from chunk scores (a doc scores its best chunk)."""

    def __init__(self, codes: list[str]):
        self.docs = sorted(set(codes))
        index = {c: i for i, c in enumerate(self.docs)}
        self.owner = np.array([index[c] for c in codes])

    def top(self, chunk_scores: np.ndarray, k: int = 10) -> list[str]:
        best = np.full(len(self.docs), -np.inf, dtype=np.float64)
        np.maximum.at(best, self.owner, chunk_scores)
        order = np.argpartition(-best, k)[:k]
        return [self.docs[i] for i in order[np.argsort(-best[order])]]


def fuse(a: list[str], b: list[str], k: int = 10) -> list[str]:
    score: dict[str, float] = {}
    for ranking in (a, b):
        for r, code in enumerate(ranking, 1):
            score[code] = score.get(code, 0) + 1 / (RRF_K + r)
    return sorted(score, key=lambda c: -score[c])[:k]


def run(method: Method, texts: list[str], codes: list[str], queries: list[str]) -> tuple[list[list[str]], dict]:
    ranker = Ranker(codes)
    t = time.time()
    if method.model is None:
        stem = Stemmer.Stemmer("english")
        retriever = bm25s.BM25()
        retriever.index(bm25s.tokenize(texts, stemmer=stem, show_progress=False), show_progress=False)
        built = time.time() - t
        tops = [ranker.top(retriever.get_scores(bm25s.tokenize(q, stemmer=stem, return_ids=False, show_progress=False)[0]), DEPTH)
                for q in queries]
        return tops, {"build_s": round(built, 1)}
    enc = StaticEncoder.load(MODELS / method.model, drop_unk=method.drop_unk, dims=method.dims)
    vectors = quantize(enc.encode(texts), method.precision)
    built = time.time() - t
    q = enc.encode(queries)
    tops = [ranker.top(vectors @ qv, DEPTH) for qv in q]
    return tops, {"build_s": round(built, 1), "dims": enc.dims,
                  "index_mb": round(len(texts) * bytes_per_vector(enc.dims, method.precision) / 1e6, 2)}


def score(tops: list[list[str]], targets: list[str]) -> dict:
    ranks = [t.index(g) + 1 if g in t[:10] else None for t, g in zip(tops, targets)]
    n = len(ranks)
    return {"mrr@10": round(sum(1 / r for r in ranks if r) / n, 3),
            "r@1": round(sum(1 for r in ranks if r == 1) / n, 3),
            "r@10": round(sum(1 for r in ranks if r) / n, 3), "n": n}


def record(metrics: list, ranks: dict, unit: str, set_name: str, name: str, items: list, tops: list, info: dict) -> None:
    targets = [g for g, _ in items]
    row = {"unit": unit, "set": set_name, "method": name, **info, **score(tops, targets)}
    logger.info(row)
    metrics.append(row)
    if set_name == "paraphrase":
        ranks[f"{unit}/{set_name}/{name}"] = [[g, q, t[:10]] for (g, q), t in zip(items, tops)]


def head_to_head(metrics: list, unit: str, set_name: str, targets: list[str], deep: dict) -> None:
    """Per query, whether BM25 or a static model ranks the target better (unranked = 101)."""
    rank = lambda tops, g: tops.index(g) + 1 if g in tops else DEPTH + 1  # noqa: E731
    for name in ("blink-8M/256", "lattice-retrieval/256"):
        a = [rank(t, g) for t, g in zip(deep["bm25"], targets)]
        b = [rank(t, g) for t, g in zip(deep[name], targets)]
        row = {"unit": unit, "set": set_name, "head_to_head": f"bm25 vs {name}",
               "bm25_better": sum(x < y for x, y in zip(a, b)), "static_better": sum(y < x for x, y in zip(a, b)),
               "tie": sum(x == y for x, y in zip(a, b))}
        logger.info(row)
        metrics.append(row)


def title_set(docs: list[Doc], n: int, seed: int) -> list[tuple[str, str]]:
    pool = [d for d in docs if len(d.text.split()) >= 60 and d.title.lower() not in (d.summary + d.text).lower()]
    return [(d.code, d.title) for d in random.Random(seed).sample(pool, n)]


def main(db: str, out: str = "out", n_titles: int = 600, seed: int = 20261220) -> None:
    target = Path(out)
    target.mkdir(parents=True, exist_ok=True)
    docs = load(Path(db))
    para = [tuple(q) for q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    sets = {"paraphrase": (para, True), "title": (title_set(docs, n_titles, seed), False)}
    metrics: list[dict] = []
    ranks: dict = {}
    for unit in ("doc", "section"):
        for set_name, (items, with_title) in sets.items():
            texts, codes = chunks(docs, unit, with_title)
            targets, queries = [c for c, _ in items], [q for _, q in items]
            deep: dict[str, list[list[str]]] = {}
            for m in METHODS:
                if m.precision != "f32" and unit == "doc":
                    continue  # precision is a question for the section index
                tops, info = run(m, texts, codes, queries)
                deep[m.name] = tops
                record(metrics, ranks, unit, set_name, m.name, items, tops, {"chunks": len(texts), **info})
            for name, other in HYBRIDS:
                tops = [fuse(a, b, DEPTH) for a, b in zip(deep["bm25"], deep[other])]
                deep[name] = tops
                record(metrics, ranks, unit, set_name, name, items, tops, {"chunks": len(texts), "build_s": 0})
            head_to_head(metrics, unit, set_name, targets, deep)
    (target / "metrics.json").write_text(json.dumps(metrics, indent=1) + "\n")
    (target / "ranks.json").write_text(json.dumps({k: v for k, v in ranks.items() if v}, indent=1) + "\n")
    report(metrics, ranks, {d.code: d.title for d in docs}, target / "report.md")


def report(metrics: list[dict], ranks: dict, titles: dict, path: Path) -> None:
    lines = ["# Static embeddings vs BM25 on nucleation", "",
             "| unit | set | method | MRR@10 | R@1 | R@10 | index MB | build s |", "|---|---|---|---|---|---|---|---|"]
    for r in metrics:
        if "head_to_head" in r:
            continue
        lines.append(f"| {r['unit']} | {r['set']} | {r['method']} | {r['mrr@10']} | {r['r@1']} | {r['r@10']} "
                     f"| {r.get('index_mb', '')} | {r['build_s']} |")
    lines += ["", "Per query, which ranks the target higher (a target outside the top 100 ranks 101):", "",
              "| unit | set | pair | BM25 better | static better | tie |", "|---|---|---|---|---|---|"]
    for r in metrics:
        if "head_to_head" in r:
            lines.append(f"| {r['unit']} | {r['set']} | {r['head_to_head']} | {r['bm25_better']} | {r['static_better']} | {r['tie']} |")
    lines += ["", "## Paraphrase queries, section index: where the target ranked, and the top three", ""]
    for key in ("section/paraphrase/bm25", "section/paraphrase/blink-8M/256", "section/paraphrase/bm25+blink-8M/256"):
        lines += [f"### {key.split('/', 2)[2]}", ""]
        for g, q, t in ranks[key]:
            at = t.index(g) + 1 if g in t else "—"
            top = "; ".join(f"{c} {titles.get(c, '')[:50]}" for c in t[:3])
            lines.append(f"- **{at}** `{g}` — {q}  \n  top: {top}")
        lines.append("")
    path.write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    fire.Fire(main)
