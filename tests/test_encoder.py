# tests/test_encoder.py
"""encoder.py's plain lookup-and-mean agrees with each model's reference library."""

from pathlib import Path

import numpy as np
import pytest

from mantle.search.encoder import StaticEncoder
from mantle.search.models import MODELS_DIR as MODELS

TEXTS = [
    "Control allocation is a cost-benefit computation",
    "Ünïcödé — émigré 𝔘 ☃ xqzzyq",  # accents stripped, two unknown tokens
    "ADR-065 rests on CLAIM-162",
    "",
]


def need(name: str) -> Path:
    path = MODELS / name
    if not (path / "model.safetensors").exists():
        pytest.skip(f"{name} not downloaded (python -m mantle.search.models)")
    return path


@pytest.mark.parametrize("name", ["minishlab__blink-8M", "minishlab__potion-retrieval-32M"])
def test_matches_model2vec(name: str) -> None:
    from model2vec import StaticModel

    path = need(name)
    ref = StaticModel.from_pretrained(str(path)).encode(TEXTS)
    mine = StaticEncoder.load(path, drop_unk=True).encode(TEXTS)
    assert mine.dtype == np.float32
    np.testing.assert_allclose(mine, ref, atol=1e-5)


def test_keeps_unknown_tokens_when_asked() -> None:
    # sentence-transformers' StaticEmbedding averages every token id the
    # tokenizer gives, [UNK] included; model2vec drops [UNK].
    path = need("minishlab__blink-8M")
    keep = StaticEncoder.load(path, drop_unk=False).encode([TEXTS[1]])[0]
    drop = StaticEncoder.load(path, drop_unk=True).encode([TEXTS[1]])[0]
    assert not np.allclose(keep, drop)


def test_truncates_dimensions_then_normalizes() -> None:
    path = need("minishlab__blink-8M")
    v = StaticEncoder.load(path, drop_unk=True, dims=64).encode(TEXTS[:1])[0]
    assert v.shape == (64,)
    assert abs(float(np.linalg.norm(v)) - 1) < 1e-5


def test_empty_text_is_a_zero_vector() -> None:
    path = need("minishlab__blink-8M")
    assert not StaticEncoder.load(path, drop_unk=True).encode([""])[0].any()
