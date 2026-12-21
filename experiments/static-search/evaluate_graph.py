# experiments/static-search/evaluate_graph.py
"""Does lifting a doc by its best linked neighbour's score help find it?

    python evaluate_graph.py --db nuc.db [--out out]

blink-8M/256/int8 sections, exhaustive (as the site searches), queries
encoded from int8 token rows (as the browser does), on both known-item
sets of evaluate.py. A doc scores s + alpha * max(s of its neighbours)
(rank.boost; links undirected). Writes out/graph.json and out/graph.md.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
import numpy as np
from loguru import logger

from mantle.search.corpus import chunks, edges_of, load
from mantle.search.encoder import StaticEncoder
from evaluate import MODELS, title_set
from mantle.search.ivf import build, quantize_rows
from mantle.search.layout import Tokens
from mantle.search.rank import boost, doc_scores, graph, order
from mantle.search.reference import encode

ALPHAS = [0.0, 0.1, 0.2, 0.3, 0.5, 1.0]


def main(db: str, out: str = "out", n_titles: int = 600, seed: int = 20261220) -> None:
    docs = load(Path(db))
    at = {d.code: i for i, d in enumerate(docs)}
    g = graph(np.array([(at[a], at[b]) for a, b in edges_of(Path(db))]), len(docs))
    enc = StaticEncoder.load(MODELS / "minishlab__blink-8M", drop_unk=True)
    tokens = Tokens(*quantize_rows(enc.table))
    para = [tuple(q) for q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    rows = []
    for set_name, items, with_title in [("paraphrase", para, True), ("title", title_set(docs, n_titles, seed), False)]:
        texts, owners = chunks(docs, "section", with_title)
        index = build(enc.encode(texts), np.array([at[c] for c in owners]), 1, seed=seed)
        base = [doc_scores(index, encode(enc.ids(q), tokens, enc.dims), len(docs), 1) for _, q in items]
        for alpha in ALPHAS:
            ranks = []
            for (code, _), s in zip(items, base):
                ranked = order(boost(s, g, alpha) if alpha else s)
                ranks.append(int(np.flatnonzero(ranked == at[code])[0]) + 1)
            r = np.array(ranks)
            row = {"set": set_name, "alpha": alpha, "n": len(r), "mrr@10": round(float(np.mean(np.where(r <= 10, 1 / r, 0))), 3),
                   "r@10": round(float(np.mean(r <= 10)), 3), "r@50": round(float(np.mean(r <= 50)), 3),
                   "median_rank": float(np.median(r))}
            logger.info(row)
            rows.append(row)
    Path(out).mkdir(parents=True, exist_ok=True)
    (Path(out) / "graph.json").write_text(json.dumps(rows, indent=1) + "\n")
    lines = ["| set | alpha | MRR@10 | R@10 | R@50 | median rank |", "|---|---|---|---|---|---|"]
    lines += [f"| {r['set']} | {r['alpha']} | {r['mrr@10']} | {r['r@10']} | {r['r@50']} | {r['median_rank']} |" for r in rows]
    (Path(out) / "graph.md").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    fire.Fire(main)
