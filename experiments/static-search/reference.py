# experiments/static-search/reference.py
"""Search as the browser does it, from the built files alone: the answer it must give.

    python reference.py web/data "a query"
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
import numpy as np
from tokenizers import Tokenizer

from evaluate import MODELS
from ivf import probe, search
from layout import Tokens, read


def encode(ids: list[int], tokens: Tokens, dims: int) -> np.ndarray | None:
    """A query from its token ids: int8 rows, mean, normalize, float32. None for no tokens."""
    if not ids:
        return None
    v = tokens.rows(ids).astype(np.float64).mean(axis=0)
    return (v / np.linalg.norm(v)).astype(np.float32)


class Reference:
    def __init__(self, data: Path):
        self.data = Path(data)
        self.index, self.tokens, self.manifest = read(self.data)
        model = MODELS / self.manifest["model"].replace("/", "__")  # the page reads data/vocab.json instead
        self.tokenizer = Tokenizer.from_file(str(model / "tokenizer.json"))
        self.tokenizer.no_truncation()
        self.tokenizer.no_padding()
        self.unk = self.manifest["tokenizer"]["unkId"]

    def ids(self, text: str) -> list[int]:
        return [i for i in self.tokenizer.encode(text, add_special_tokens=False).ids if i != self.unk]

    def doc(self, i: int) -> list[str]:
        shard = self.manifest["docShard"]
        return json.loads((self.data / "docs" / f"{i // shard}.json").read_text())[i % shard]

    def search(self, text: str, nprobe: int | None = None, k: int = 10) -> dict:
        nprobe = nprobe or self.manifest["nprobe"]
        ids = self.ids(text)
        q = encode(ids, self.tokens, self.manifest["dims"])
        if q is None:
            return {"ids": ids, "clusters": [], "results": []}
        return {"ids": ids, "clusters": probe(self.index, q, nprobe),
                "results": [[*self.doc(d), s] for d, s in search(self.index, q, nprobe, k)]}


def main(data: str, query: str, nprobe: int | None = None) -> None:
    for code, title, s in Reference(Path(data)).search(query, nprobe)["results"]:
        print(f"{s:.4f}  {code}  {title}")


if __name__ == "__main__":
    fire.Fire(main)
