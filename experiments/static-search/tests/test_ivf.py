# experiments/static-search/tests/test_ivf.py
import numpy as np

from ivf import build, kmeans, quantize_rows, search


def unit(x: np.ndarray) -> np.ndarray:
    return (x / np.linalg.norm(x, axis=1, keepdims=True)).astype(np.float32)


def blobs(seed: int = 0) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    centres = unit(rng.normal(size=(3, 16)))
    x = unit(np.repeat(centres, 40, axis=0) + 0.05 * rng.normal(size=(120, 16)))
    return x, np.repeat(np.arange(3), 40)


def test_quantize_rows_is_within_half_a_step() -> None:
    x = unit(np.random.default_rng(1).normal(size=(50, 32)))
    q, scale = quantize_rows(x)
    assert q.dtype == np.int8 and scale.shape == (50,)
    assert np.all(np.abs(q * scale[:, None] - x) <= scale[:, None] / 2 + 1e-7)


def test_kmeans_is_seeded_and_recovers_separated_blobs() -> None:
    x, truth = blobs()
    c1, a1 = kmeans(x, 3, seed=7)
    c2, a2 = kmeans(x, 3, seed=7)
    assert np.array_equal(a1, a2) and np.allclose(c1, c2)
    assert {frozenset(np.flatnonzero(a1 == k)) for k in range(3)} == {frozenset(np.flatnonzero(truth == k)) for k in range(3)}
    for k in range(3):  # a centroid is its members' mean direction
        m = x[a1 == k].sum(axis=0)
        assert np.allclose(c1[k], m / np.linalg.norm(m), atol=1e-6)


def test_kmeans_keeps_no_empty_cluster() -> None:
    x, _ = blobs()
    _, a = kmeans(x, 10, seed=3)
    assert set(a.tolist()) == set(range(10))


def test_probing_every_cluster_is_exhaustive_search_over_the_stored_vectors() -> None:
    x, _ = blobs()
    owner = np.arange(120) // 4  # 30 docs of 4 chunks
    index = build(x, owner, n_clusters=6, seed=0)
    q = x[17]
    stored = np.vstack([v.astype(np.float64) for v, _ in index.clusters]) * index.scale
    owners = np.concatenate([d for _, d in index.clusters])
    best = {}
    for s, d in zip(stored @ q, owners):
        best[int(d)] = max(best.get(int(d), -np.inf), s)
    want = sorted(best, key=lambda d: -best[d])[:10]
    assert [d for d, _ in search(index, q, nprobe=6)] == want


def test_one_probe_returns_only_docs_from_the_nearest_cluster() -> None:
    x, _ = blobs()
    index = build(x, np.arange(120), n_clusters=6, seed=0)
    q = x[50]
    nearest = int(np.argmax(index.centroids @ q))
    assert {d for d, _ in search(index, q, nprobe=1)} <= set(index.clusters[nearest][1].tolist())
