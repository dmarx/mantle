# experiments/static-search/encoder.py
"""A static embedding model as what it is: a tokenizer and a table.

Encoding a text is: tokenize (no special tokens), optionally drop [UNK],
look up one row per token, average, keep the first `dims` dimensions,
L2-normalize. That is what model2vec computes for blink and potion
(`drop_unk=True`; tests/test_encoder.py checks it against model2vec) and
what sentence-transformers' StaticEmbedding computes for lattice
(`drop_unk=False`: EmbeddingBag mean over every id the tokenizer gives).
It is also all a browser needs to do, with only the query's rows fetched.

No truncation by length: chunks here are section-sized. (model2vec cuts at
the model's configured max_length, 512 tokens for potion, 8,192 for blink.)
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
from safetensors.numpy import load_file
from tokenizers import Tokenizer


@dataclass(frozen=True)
class StaticEncoder:
    tokenizer: Tokenizer
    table: np.ndarray  # (vocab, dims), float32
    drop_unk: bool
    unk_id: int | None

    @classmethod
    def load(cls, path: Path, drop_unk: bool, dims: int | None = None) -> StaticEncoder:
        weights = load_file(str(path / "model.safetensors"))
        if len(weights) != 1:
            raise ValueError(f"{path}: expected one embedding table, found {sorted(weights)}")
        table = next(iter(weights.values())).astype(np.float32)
        if dims is not None:
            if dims > table.shape[1]:
                raise ValueError(f"{path}: has {table.shape[1]} dimensions, not {dims}")
            table = np.ascontiguousarray(table[:, :dims])
        tokenizer = Tokenizer.from_file(str(path / "tokenizer.json"))
        tokenizer.no_truncation()
        tokenizer.no_padding()
        return cls(tokenizer, table, drop_unk, tokenizer.token_to_id("[UNK]"))

    @property
    def dims(self) -> int:
        return self.table.shape[1]

    def ids(self, text: str) -> list[int]:
        ids = self.tokenizer.encode(text, add_special_tokens=False).ids
        return [i for i in ids if i != self.unk_id] if self.drop_unk else ids

    def encode(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), self.dims), dtype=np.float32)
        for row, enc in enumerate(self.tokenizer.encode_batch(texts, add_special_tokens=False)):
            ids = [i for i in enc.ids if i != self.unk_id] if self.drop_unk else enc.ids
            if not ids:
                continue
            v = self.table[ids].mean(axis=0)
            norm = np.linalg.norm(v)
            out[row] = v / norm if norm else v
        return out
