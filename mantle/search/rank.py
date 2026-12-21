# mantle/search/rank.py
"""Ranking every document for a query, with the options that use the record's graph.

The browser's web/src/core/rank.js does exactly this; reference.py uses it
to write the answers the page is checked against.
- `doc_scores`: a doc scores as its best chunk, over the probed clusters
  (all of them in the default one-cluster build); unscored docs are -inf.
- `boost`: a doc gains `alpha` times its best-scoring neighbour's score.
- `within`: the docs at most `hops` links from a start doc (not the start).
- `like`: a doc's own stored chunks, averaged, as a query ("similar to").
- `order`: docs by score, ties to the lower index; unscored, filtered-out
  and excluded docs dropped.
Links are undirected here: a citation in either direction relates two docs.
"""

from __future__ import annotations

import numpy as np

from mantle.search.ivf import Index, probe

Graph = tuple[np.ndarray, np.ndarray]  # CSR: indptr (n_docs + 1,), neighbour indices


def graph(edges: np.ndarray, n_docs: int) -> Graph:
    pairs = np.vstack([edges, edges[:, ::-1]])
    pairs = pairs[pairs[:, 0] != pairs[:, 1]]
    pairs = np.unique(pairs, axis=0)  # sorted by source, then neighbour
    indptr = np.zeros(n_docs + 1, dtype=np.int64)
    np.add.at(indptr, pairs[:, 0] + 1, 1)
    return np.cumsum(indptr), pairs[:, 1].astype(np.int64)


def doc_scores(index: Index, query: np.ndarray, n_docs: int, nprobe: int) -> np.ndarray:
    weighted = query.astype(np.float64) * index.scale
    best = np.full(n_docs, -np.inf)
    for c in probe(index, query, nprobe):
        vectors, owners = index.clusters[c]
        np.maximum.at(best, owners.astype(np.int64), vectors.astype(np.float64) @ weighted)
    return best


def boost(scores: np.ndarray, g: Graph, alpha: float) -> np.ndarray:
    indptr, nbrs = g
    rows = np.repeat(np.arange(len(scores)), np.diff(indptr))
    best = np.full(len(scores), -np.inf)
    np.maximum.at(best, rows, scores[nbrs])
    lift = (scores > -np.inf) & (best > -np.inf)
    out = scores.copy()
    out[lift] = scores[lift] + alpha * best[lift]
    return out


def within(g: Graph, start: int, hops: int) -> np.ndarray:
    indptr, nbrs = g
    seen = np.zeros(len(indptr) - 1, dtype=bool)
    seen[start] = True
    frontier = [start]
    for _ in range(hops):
        nxt = []
        for d in frontier:
            for n in nbrs[indptr[d]:indptr[d + 1]]:
                if not seen[n]:
                    seen[n] = True
                    nxt.append(int(n))
        frontier = nxt
    seen[start] = False
    return seen


def like(index: Index, doc: int) -> np.ndarray | None:
    rows = [v[o == doc].astype(np.float32) * index.scale for v, o in index.clusters if np.any(o == doc)]
    if not rows:
        return None
    v = np.vstack(rows).astype(np.float64).mean(axis=0)
    return (v / np.linalg.norm(v)).astype(np.float32)


def order(scores: np.ndarray, keep: np.ndarray | None = None, exclude: int | None = None) -> np.ndarray:
    ok = scores > -np.inf
    if keep is not None:
        ok &= keep
    if exclude is not None:
        ok[exclude] = False
    docs = np.flatnonzero(ok)
    return docs[np.lexsort((docs, -scores[docs]))]
