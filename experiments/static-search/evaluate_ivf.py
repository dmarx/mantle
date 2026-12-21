# experiments/static-search/evaluate_ivf.py
"""What an IVF index costs blink-8M/256/int8 sections, in quality and in bytes per query.

    python evaluate_ivf.py --db nuc.db [--out out]

For each cluster count and probe count, on both query sets of evaluate.py:
- MRR@10 and R@10 of the target;
- overlap@10 with exhaustive search over the same stored vectors (what
  clustering alone loses);
- the bytes a query fetches: its token rows plus the clusters it probes.
  The centroids are fetched once per visit and reported apart.

The query is encoded from int8 token rows, as the browser encodes it.
Writes out/ivf.json and out/ivf.md.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
import numpy as np
from loguru import logger

from mantle.search.corpus import chunks, load
from mantle.search.encoder import StaticEncoder
from evaluate import MODELS, score, title_set
from mantle.search.ivf import build, quantize_rows, search
from mantle.search.layout import ROW, Tokens
from mantle.search.reference import encode

MODEL = "minishlab__blink-8M"
CLUSTERS = [128, 256, 512, 1024]
PROBES = [1, 2, 4, 8, 16, 32]


def main(db: str, out: str = "out", n_titles: int = 600, seed: int = 20261220) -> None:
    target = Path(out)
    target.mkdir(parents=True, exist_ok=True)
    docs = load(Path(db))
    codes = [d.code for d in docs]  # sorted: doc index = position
    at = {c: i for i, c in enumerate(codes)}
    enc = StaticEncoder.load(MODELS / MODEL, drop_unk=True)
    tokens = Tokens(*quantize_rows(enc.table))
    para = [tuple(q) for q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    sets = {"paraphrase": (para, True), "title": (title_set(docs, n_titles, seed), False)}
    rows = []
    for set_name, (items, with_title) in sets.items():
        texts, owners = chunks(docs, "section", with_title)
        vectors = enc.encode(texts)
        owner = np.array([at[c] for c in owners])
        queries = [encode(enc.ids(q), tokens, enc.dims) for _, q in items]
        token_bytes = float(np.mean([len(enc.ids(q)) for _, q in items])) * ROW(enc.dims)
        targets = [g for g, _ in items]
        for n_clusters in CLUSTERS:
            index = build(vectors, owner, n_clusters, seed=seed)
            sizes = np.array([len(d) for _, d in index.clusters])
            exhaustive = [[d for d, _ in search(index, q, n_clusters)] for q in queries]
            for nprobe in PROBES:
                tops, fetched = [], []
                for q in queries:
                    tops.append([d for d, _ in search(index, q, nprobe)])
                    nearest = np.argsort(-(index.centroids.astype(np.float64) @ q), kind="stable")[:nprobe]
                    fetched.append(sizes[nearest].sum() * (enc.dims + 4))
                overlap = np.mean([len(set(a) & set(b)) / max(len(b), 1) for a, b in zip(tops, exhaustive)])
                row = {"set": set_name, "clusters": n_clusters, "nprobe": nprobe,
                       **score([[codes[d] for d in t] for t in tops], targets),
                       "overlap@10": round(float(overlap), 3),
                       "query_kb": round((float(np.mean(fetched)) + token_bytes) / 1e3, 1),
                       "max_cluster_kb": round(sizes.max() * (enc.dims + 4) / 1e3, 1),
                       "centroids_kb": round(n_clusters * ROW(enc.dims) / 1e3, 1)}
                logger.info(row)
                rows.append(row)
            ex = score([[codes[d] for d in t] for t in exhaustive], targets)
            rows.append({"set": set_name, "clusters": n_clusters, "nprobe": "all", **ex, "overlap@10": 1.0,
                         "query_kb": round((len(texts) * (enc.dims + 4) + token_bytes) / 1e3, 1)})
    (target / "ivf.json").write_text(json.dumps(rows, indent=1) + "\n")
    lines = ["| set | clusters | nprobe | MRR@10 | R@10 | overlap@10 | KB per query | largest cluster KB | centroids KB |",
             "|---|---|---|---|---|---|---|---|---|"]
    lines += [f"| {r['set']} | {r['clusters']} | {r['nprobe']} | {r['mrr@10']} | {r['r@10']} | {r['overlap@10']} "
              f"| {r['query_kb']} | {r.get('max_cluster_kb', '')} | {r.get('centroids_kb', '')} |" for r in rows]
    (target / "ivf.md").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    fire.Fire(main)
