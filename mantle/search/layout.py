# mantle/search/layout.py
"""The search index as files a static site serves, and the same files read back.

Every row file is fixed-width rows of `ROW(dims)` bytes: a float32 scale,
then `dims` int8 values (value = int8 * scale), little-endian. A browser
fetches one row with an HTTP Range request.

- `tokens.bin`: the model's table, one row per token id.
- `centroids.bin`: one row per cluster.
- `clusters.bin`: the clusters back to back. Cluster c is `n` int8
  vectors (`dims` bytes each, scaled by the manifest's per-dimension
  `scale`), then `n` uint32 doc indices. Its byte offset and `n` are
  `manifest["clusters"][c]`.
- `docs/<k>.json`: [code, title] for doc indices k*doc_shard onwards.
- `manifest.json`: everything else.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from mantle.search.ivf import Index, quantize_rows


def ROW(dims: int) -> int:  # noqa: N802 - a size, read like a constant
    return 4 + dims


def write_rows(path: Path, x: np.ndarray) -> None:
    q, scale = quantize_rows(x)
    rows = np.empty((len(x), ROW(x.shape[1])), dtype=np.uint8)
    rows[:, :4] = scale.astype("<f4").view(np.uint8).reshape(-1, 4)
    rows[:, 4:] = q.view(np.uint8)
    path.write_bytes(rows.tobytes())


def read_rows(path: Path, dims: int) -> tuple[np.ndarray, np.ndarray]:
    raw = np.frombuffer(path.read_bytes(), dtype=np.uint8).reshape(-1, ROW(dims))
    return raw[:, 4:].view(np.int8), raw[:, :4].copy().view("<f4").ravel()


@dataclass(frozen=True)
class Tokens:
    q: np.ndarray
    scale: np.ndarray

    def rows(self, ids: list[int]) -> np.ndarray:
        return self.q[ids].astype(np.float32) * self.scale[ids, None]


def write(out: Path, index: Index, table: np.ndarray, docs: list[tuple[str, str]], meta: dict, doc_shard: int = 256) -> dict:
    out = Path(out)
    (out / "docs").mkdir(parents=True, exist_ok=True)
    dims = table.shape[1]
    write_rows(out / "tokens.bin", table)
    # Stored centroids are already dequantized rows; requantizing them returns the same int8 values.
    write_rows(out / "centroids.bin", index.centroids)
    offsets, blob = [], bytearray()
    for vectors, owners in index.clusters:
        offsets.append([len(blob), len(owners)])
        blob += vectors.tobytes() + owners.astype("<u4").tobytes()
    (out / "clusters.bin").write_bytes(bytes(blob))
    for k in range(0, len(docs), doc_shard):
        (out / "docs" / f"{k // doc_shard}.json").write_text(json.dumps(docs[k:k + doc_shard], ensure_ascii=False))
    manifest = {**meta, "dims": dims, "row": ROW(dims), "docs": len(docs), "docShard": doc_shard,
                "chunks": sum(len(o) for _, o in index.clusters), "scale": index.scale.tolist(), "clusters": offsets}
    (out / "manifest.json").write_text(json.dumps(manifest))
    return manifest


def read(out: Path) -> tuple[Index, Tokens, dict]:
    out = Path(out)
    manifest = json.loads((out / "manifest.json").read_text())
    dims = manifest["dims"]
    tq, ts = read_rows(out / "tokens.bin", dims)
    cq, cs = read_rows(out / "centroids.bin", dims)
    blob = (out / "clusters.bin").read_bytes()
    clusters = []
    for offset, n in manifest["clusters"]:
        vectors = np.frombuffer(blob, dtype=np.int8, count=n * dims, offset=offset).reshape(n, dims)
        owners = np.frombuffer(blob, dtype="<u4", count=n, offset=offset + n * dims)
        clusters.append((vectors, owners))
    index = Index(np.array(manifest["scale"], dtype=np.float32), (cq * cs[:, None]).astype(np.float32), clusters)
    return index, Tokens(tq, ts), manifest
