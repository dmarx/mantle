# tests/test_layout.py
import numpy as np

from mantle.search.ivf import build, quantize_rows
from mantle.search.layout import ROW, read, write


def test_written_files_read_back_to_the_same_index_and_token_rows(tmp_path) -> None:
    rng = np.random.default_rng(0)
    x = rng.normal(size=(60, 8)).astype(np.float32)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    index = build(x, np.arange(60) // 3, n_clusters=4, seed=0)
    table = rng.normal(size=(25, 8)).astype(np.float32)
    docs = [(f"D-{i}", f"title {i}") for i in range(20)]
    write(tmp_path, index, table, docs, {"model": "test"}, doc_shard=7)

    back, tokens, manifest = read(tmp_path)
    assert np.allclose(back.scale, index.scale) and np.allclose(back.centroids, index.centroids)
    for (v1, d1), (v2, d2) in zip(index.clusters, back.clusters):
        assert np.array_equal(v1, v2) and np.array_equal(d1, d2)
    q, s = quantize_rows(table)
    assert np.allclose(tokens.rows([3, 24]), (q * s[:, None])[[3, 24]])
    assert (tmp_path / "tokens.bin").stat().st_size == 25 * ROW(8)
    assert manifest["model"] == "test" and manifest["docs"] == 20
    assert [len(json_rows) for json_rows in manifest_shards(tmp_path)] == [7, 7, 6]


def manifest_shards(path) -> list[list]:
    import json
    return [json.loads((path / "docs" / f"{k}.json").read_text()) for k in range(3)]
