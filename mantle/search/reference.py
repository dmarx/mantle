# mantle/search/reference.py
"""Search as the browser does it, from the built files alone: the answer it must give.

    python -m mantle.search.reference site/search "a query" [--scheme LIT] [--boost 0.3] [--near ADR-065 --hops 2] [--page 2]
    python -m mantle.search.reference site/search --like ADR-065
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
import numpy as np
from tokenizers import Tokenizer

from mantle.search import rank
from mantle.search.models import MODELS_DIR
from mantle.search.layout import Tokens, read


def encode(ids: list[int], tokens: Tokens, dims: int) -> np.ndarray | None:
    """A query from its token ids: int8 rows, mean, normalize, float32. None for no tokens."""
    if not ids:
        return None
    v = tokens.rows(ids).astype(np.float64).mean(axis=0)
    return (v / np.linalg.norm(v)).astype(np.float32)


class Reference:
    def __init__(self, data: Path, models: Path = MODELS_DIR):
        self.data = Path(data)
        self.index, self.tokens, self.manifest = read(self.data)
        model = Path(models) / self.manifest["model"].replace("/", "__")  # the page reads data/vocab.json instead
        self.tokenizer = Tokenizer.from_file(str(model / "tokenizer.json"))
        self.tokenizer.no_truncation()
        self.tokenizer.no_padding()
        self.unk = self.manifest["tokenizer"]["unkId"]
        codes = json.loads((self.data / "codes.json").read_text())
        self.codes, self.schemes, self.scheme = codes["codes"], codes["schemes"], np.array(codes["scheme"])
        self.at = {c: i for i, c in enumerate(self.codes)}
        edges = np.frombuffer((self.data / "edges.bin").read_bytes(), dtype="<u4").reshape(-1, 2).astype(np.int64)
        self.graph = rank.graph(edges, len(self.codes))

    def ids(self, text: str) -> list[int]:
        return [i for i in self.tokenizer.encode(text, add_special_tokens=False).ids if i != self.unk]

    def doc(self, i: int) -> list[str]:
        shard = self.manifest["docShard"]
        return json.loads((self.data / "docs" / f"{i // shard}.json").read_text())[i % shard]

    def search(self, q: str | None = None, like: str | None = None, scheme: str | None = None, boost: float = 0.0,
               near: str | None = None, hops: int = 2, page: int = 1, size: int = 10, nprobe: int | None = None) -> dict:
        """One page of the ranking, with the options rank.py describes."""
        nprobe = nprobe or self.manifest["nprobe"]
        exclude = None
        if like is not None:
            ids, exclude = [], self.at[like]
            v = rank.like(self.index, exclude)
        else:
            ids = self.ids(q or "")
            v = encode(ids, self.tokens, self.manifest["dims"])
        if v is None:
            return {"ids": ids, "total": 0, "results": []}
        s = rank.doc_scores(self.index, v, len(self.codes), nprobe)
        if boost:
            s = rank.boost(s, self.graph, boost)
        keep = None
        if scheme is not None:
            keep = self.scheme == self.schemes.index(scheme)
        if near is not None:
            m = rank.within(self.graph, self.at[near], hops)
            keep = m if keep is None else keep & m
        ranked = rank.order(s, keep, exclude)
        shown = ranked[(page - 1) * size: page * size]
        return {"ids": ids, "total": int(len(ranked)), "results": [[*self.doc(int(d)), float(s[d])] for d in shown]}


def main(data: str, query: str = "", **options) -> None:
    for code, title, s in Reference(Path(data)).search(query or None, **options)["results"]:
        print(f"{s:.4f}  {code}  {title}")


if __name__ == "__main__":
    fire.Fire(main)
