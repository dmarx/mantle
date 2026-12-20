# experiments/static-search/fetch_models.py
"""Download the three static models the spike compares, pinned by revision.

    python fetch_models.py            # into ./models (git-ignored)
"""

from pathlib import Path

import fire
from huggingface_hub import snapshot_download
from loguru import logger

MODELS = {
    "minishlab/blink-8M": "ba7762055430a762ddaa820f27ce1595a8832783",
    "minishlab/potion-retrieval-32M": "6fc8051fab2a1e0ee76689cf08c853792ac285e7",
    "erikkaum/lattice-retrieval": "0925206b12cddc454956c2fb3207a0285bf12701",
}
FILES = ["*.json", "*.safetensors", "*.txt", "README.md"]


def main(out: str = str(Path(__file__).parent / "models")) -> None:
    for repo, revision in MODELS.items():
        target = Path(out) / repo.replace("/", "__")
        logger.info(f"{repo}@{revision[:8]} -> {target}")
        snapshot_download(repo, revision=revision, local_dir=target, allow_patterns=FILES)


if __name__ == "__main__":
    fire.Fire(main)
