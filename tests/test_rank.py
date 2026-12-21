# tests/test_rank.py
import numpy as np

from mantle.search.ivf import build
from mantle.search.rank import boost, doc_scores, graph, like, order, within

# Docs 0-4. Edges 0-1, 1-2, 3-4 (and a duplicate, a reversed copy, a self loop).
EDGES = np.array([[0, 1], [1, 2], [3, 4], [1, 0], [2, 1], [4, 4]])


def test_graph_is_undirected_without_duplicates_or_self_loops() -> None:
    indptr, nbrs = graph(EDGES, 6)
    assert [sorted(nbrs[indptr[d]:indptr[d + 1]].tolist()) for d in range(6)] == [[1], [0, 2], [1], [4], [3], []]


def test_within_counts_hops_and_leaves_out_the_start() -> None:
    g = graph(EDGES, 6)
    assert np.flatnonzero(within(g, 0, 1)).tolist() == [1]
    assert np.flatnonzero(within(g, 0, 2)).tolist() == [1, 2]
    assert np.flatnonzero(within(g, 5, 2)).tolist() == []


def test_boost_adds_alpha_times_the_best_neighbour_and_nothing_for_none() -> None:
    s = np.array([0.5, 0.1, 0.3, 0.2, 0.4, 0.6])
    b = boost(s, graph(EDGES, 6), 0.5)
    assert np.allclose(b, [0.5 + 0.05, 0.1 + 0.25, 0.3 + 0.05, 0.2 + 0.2, 0.4 + 0.1, 0.6])


def test_boost_ignores_neighbours_that_were_not_scored() -> None:
    s = np.array([0.5, -np.inf, 0.3, 0.2, 0.4, 0.6])
    b = boost(s, graph(EDGES, 6), 0.5)
    assert b[0] == 0.5 and b[1] == -np.inf and b[2] == 0.3


def test_order_sorts_by_score_then_index_and_drops_unscored_filtered_and_excluded() -> None:
    s = np.array([0.2, 0.5, -np.inf, 0.5, 0.1])
    assert order(s).tolist() == [1, 3, 0, 4]
    assert order(s, keep=np.array([True, False, True, True, True]), exclude=4).tolist() == [3, 0]


def test_doc_scores_are_each_docs_best_chunk() -> None:
    rng = np.random.default_rng(0)
    x = rng.normal(size=(12, 8)).astype(np.float32)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    index = build(x, np.arange(12) // 3, n_clusters=1)
    q = x[4]
    s = doc_scores(index, q, n_docs=5, nprobe=1)
    stored = index.clusters[0][0].astype(np.float64) * index.scale
    assert np.allclose(s[:4], (stored @ q).reshape(4, 3).max(axis=1)) and s[4] == -np.inf


def test_like_is_the_normalized_mean_of_a_docs_stored_chunks() -> None:
    rng = np.random.default_rng(1)
    x = rng.normal(size=(6, 8)).astype(np.float32)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    index = build(x, np.array([0, 1, 0, 2, 1, 0]), n_clusters=2)
    v = like(index, 0)
    stored = {}
    for vectors, owners in index.clusters:
        for row, d in zip(vectors, owners):
            stored.setdefault(int(d), []).append(row.astype(np.float32) * index.scale)
    want = np.mean(stored[0], axis=0)
    assert v.dtype == np.float32 and np.allclose(v, want / np.linalg.norm(want), atol=1e-6)
    assert like(index, 9) is None
