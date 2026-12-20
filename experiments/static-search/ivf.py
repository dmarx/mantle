# experiments/static-search/ivf.py
"""An inverted-file (IVF) vector index: chunks grouped by k-means cluster.

A query scores the cluster centroids, then only the `nprobe` nearest
clusters' chunks, so a browser fetches those clusters and nothing else.
What is stored is what is searched:
- chunk vectors: int8 with one scale per dimension (lossless here; see
  README);
- centroids: int8 with one scale per row.
`search` scores with exactly those dequantized values, in float64, as the
browser does.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


def quantize_rows(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """int8 rows and one float32 scale per row (row ≈ q * scale)."""
    scale = (np.abs(x).max(axis=1) / 127).astype(np.float32)
    scale[scale == 0] = 1
    return np.round(x / scale[:, None]).astype(np.int8), scale


def quantize_dims(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """int8 rows and one float32 scale per dimension (row ≈ q * scale)."""
    scale = (np.abs(x).max(axis=0) / 127).astype(np.float32)
    scale[scale == 0] = 1
    return np.round(x / scale).astype(np.int8), scale


def seeds(x: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    """k-means++: each next seed drawn with probability ∝ its distance (1 - cos) to the nearest seed so far."""
    chosen = [int(rng.integers(len(x)))]
    dist = 1 - x @ x[chosen[0]]
    for _ in range(k - 1):
        d = np.clip(dist, 0, None).astype(np.float64)
        nxt = int(rng.choice(len(x), p=d / d.sum())) if d.sum() > 0 else int(rng.integers(len(x)))
        chosen.append(nxt)
        dist = np.minimum(dist, 1 - x @ x[nxt])
    return x[chosen].copy()


def kmeans(x: np.ndarray, k: int, iters: int = 25, seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
    """Spherical k-means on unit rows, k-means++ seeded: (unit centroids, assignment).

    An emptied cluster is reseeded with the point farthest from its centroid,
    so every cluster ends with at least one point.
    """
    c = seeds(x, k, np.random.default_rng(seed))
    for _ in range(iters + 1):
        sims = x @ c.T
        a = np.argmax(sims, axis=1)
        counts = np.bincount(a, minlength=k)
        for empty in np.flatnonzero(counts == 0):
            far = int(np.argmin(sims[np.arange(len(x)), a]))
            a[far] = empty
            sims[far, :] = np.inf  # not picked twice
            counts = np.bincount(a, minlength=k)
        sums = np.zeros_like(c, dtype=np.float64)
        np.add.at(sums, a, x)
        c = (sums / np.linalg.norm(sums, axis=1, keepdims=True)).astype(np.float32)
    return c, a


@dataclass(frozen=True)
class Index:
    scale: np.ndarray  # (dims,) float32: chunk vector = q * scale
    centroids: np.ndarray  # (k, dims) float32, as stored (dequantized int8 rows)
    clusters: list[tuple[np.ndarray, np.ndarray]]  # per cluster: int8 (n, dims) vectors, uint32 (n,) doc indices


def build(vectors: np.ndarray, owner: np.ndarray, n_clusters: int, seed: int = 0) -> Index:
    centroids, assign = kmeans(vectors, n_clusters, seed=seed)
    q, scale = quantize_dims(vectors)
    cq, cs = quantize_rows(centroids)
    clusters = []
    for k in range(n_clusters):
        members = np.flatnonzero(assign == k)
        clusters.append((q[members], owner[members].astype(np.uint32)))
    return Index(scale, (cq * cs[:, None]).astype(np.float32), clusters)


def probe(index: Index, query: np.ndarray, nprobe: int) -> list[int]:
    """The clusters a query reads: its `nprobe` best centroids, best first."""
    s = index.centroids.astype(np.float64) @ query.astype(np.float64)
    return sorted(range(len(s)), key=lambda k: (-s[k], k))[:nprobe]


def search(index: Index, query: np.ndarray, nprobe: int, k: int = 10) -> list[tuple[int, float]]:
    """Top `k` (doc index, score); a doc scores as its best chunk; ties go to the lower doc index."""
    weighted = query.astype(np.float64) * index.scale
    picked = [index.clusters[c] for c in probe(index, query, nprobe)]
    scores = np.concatenate([v.astype(np.float64) @ weighted for v, _ in picked])
    docs = np.concatenate([d for _, d in picked]).astype(np.int64)
    order = np.lexsort((-scores, docs))  # by doc, best chunk first
    first = order[np.r_[True, docs[order][1:] != docs[order][:-1]]]
    docs, scores = docs[first], scores[first]
    top = np.lexsort((docs, -scores))[:k]  # best score first, ties to the lower doc index
    return list(zip(docs[top].tolist(), scores[top].tolist()))
