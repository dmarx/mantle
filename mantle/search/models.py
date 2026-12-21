# mantle/search/models.py
"""The static embedding models, pinned by revision, and where they are kept.

    python -m mantle.search.models [--only minishlab/blink-8M] [--out models]

The site's search uses MODEL; the others are the ones the search spike
compared it with (experiments/static-search). They are downloaded, never
committed: `models/` at the repository root is ignored.
"""

from pathlib import Path

import fire
from huggingface_hub import snapshot_download
from loguru import logger

MODEL = "minishlab/blink-8M"
REVISIONS = {
    "minishlab/blink-8M": "ba7762055430a762ddaa820f27ce1595a8832783",
    "minishlab/potion-retrieval-32M": "6fc8051fab2a1e0ee76689cf08c853792ac285e7",
    "erikkaum/lattice-retrieval": "0925206b12cddc454956c2fb3207a0285bf12701",
}
FILES = ["*.json", "*.safetensors", "*.txt", "README.md"]
MODELS_DIR = Path(__file__).resolve().parents[2] / "models"


def model_dir(repo: str, models: Path = MODELS_DIR) -> Path:
    return Path(models) / repo.replace("/", "__")


def fetch(only: str | None = None, out: str = str(MODELS_DIR)) -> None:
    for repo, revision in REVISIONS.items():
        if only and repo != only:
            continue
        target = model_dir(repo, Path(out))
        logger.info(f"{repo}@{revision[:8]} -> {target}")
        snapshot_download(repo, revision=revision, local_dir=target, allow_patterns=FILES)


if __name__ == "__main__":
    fire.Fire(fetch)
