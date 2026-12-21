# experiments/static-search/expected.py
"""The answers the site's Blink8M search must give on nucleation's record:
the reference search (mantle/search/reference.py) over the built index.

    python -m mantle.search.index --db nuc.db --out ../../site/search --corpus out/corpus.json
    python write_corpus.py --db nuc.db        # out/title-set.json
    python expected.py --db nuc.db
    node web/expected-bm25.mjs                # out/expected-bm25.json
    node ../../scripts/check-search.mjs out/expected.json out/expected-bm25.json

Queries, "similar to" documents, pages and options, each alone and
together. The codes are nucleation's, so this runs on that record only.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from loguru import logger

from evaluate import title_set
from mantle.search.corpus import load
from mantle.search.reference import Reference

HERE = Path(__file__).parent


def main(db: str, data: str = str(HERE / "../../site/search"), expected: str = str(HERE / "out/expected.json"),
         seed: int = 20261220) -> None:
    docs = load(Path(db))
    ref = Reference(Path(data))
    para = [q for _, q in json.loads((HERE / "queries.json").read_text())["queries"]]
    titles = [q for _, q in title_set(docs, 100, seed)]
    queries = para + titles + ["", "[UNK]", "xqzzyqxqzzyq", "Ünïcödé émigré", "ADR-065"]
    cases = [{"q": q} for q in queries]
    # The options, each alone and together, on a few queries and docs.
    for q in para[:6]:
        cases += [{"q": q, "page": 3}, {"q": q, "page": 1442}, {"q": q, "scheme": "CLAIM"}, {"q": q, "boost": 0.3},
                  {"q": q, "near": "ADR-065", "hops": 2}, {"q": q, "scheme": "LIT", "boost": 0.3, "page": 2}]
    for code in ["ADR-065", "LIT-1676", "THEORY-1458", "CLAIM-830"]:
        cases += [{"like": code}, {"like": code, "page": 2}, {"like": code, "near": code, "hops": 1}, {"like": code, "boost": 0.3}]
    Path(expected).parent.mkdir(parents=True, exist_ok=True)
    Path(expected).write_text(json.dumps([{"options": c, **ref.search(**c)} for c in cases], ensure_ascii=False) + "\n")
    logger.info(f"{len(cases)} expected searches -> {expected}")


if __name__ == "__main__":
    fire.Fire(main)
