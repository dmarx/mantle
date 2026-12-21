# experiments/static-search/make_vectors.py
"""Write ../../tests/wordpiece-vectors.json: texts and the ids blink-8M's tokenizer gives them.

    python make_vectors.py --db nuc.db

The JS tokenizer is tested against these, so it agrees with `tokenizers`
on edge cases (accents, CJK, controls, long words, punctuation) and on the
record's own queries, titles and section openings.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

import fire

from mantle.search.corpus import chunks, load
from mantle.search.encoder import StaticEncoder
from evaluate import MODELS

EDGES = [
    "", "Control allocation is a cost-benefit computation", "Ünïcödé — émigré 𝔘 ☃ xqzzyq",
    "ADR-065 rests on CLAIM-162", "İstanbul", "naïve café", "日本語のテキスト", "한국어 텍스트", "tab\there\nnewline\r\n",
    "x" * 99, "x" * 100, "x" * 101, "don't", "e.g. (a) [b] {c}", "$100 + 5% = <ok> | ^ ~ `",
    "zero\u200bwidth", "soft\u00adhyphen", "Ⅻ ligature ﬁ", "emoji 😀 test", "ǅ titlecase Ǆ", "ß straße",
    "Ελληνικά", "℃ ℉", "\x07bell", "\ufeffbom", "\u0301combining at start", "a\u0300 e\u0301",
    "UPPERCASE MIXED Case", "100,000.50", "e-mail@example.com", "https://x.org/a?b=c#frag", "#tag", "under_score",
    "‘curly’ “quotes”", "…ellipsis", "–en —em", "\u00a0nbsp\u2003em-space\u3000ideographic", "\u2028line sep",
    "\x00nul", "\ufffdreplacement", "ﬀ ﬃ", "Å Å", "ﬆ", "Ǳ", "ǈ", "ﾊﾝｶｸ", "ａｂｃ", "\U0001d400\U0001d401",
    "antidisestablishmentarianism", "pneumonoultramicroscopicsilicovolcanoconiosis", "[UNK] [unk]",
]


def main(db: str, out: str = "../../tests/wordpiece-vectors.json", seed: int = 20261220) -> None:
    enc = StaticEncoder.load(MODELS / "minishlab__blink-8M", drop_unk=False)
    docs = load(Path(db))
    rng = random.Random(seed)
    queries = [q for _, q in json.loads((Path(__file__).parent / "queries.json").read_text())["queries"]]
    titles = [d.title for d in rng.sample(docs, 300)]
    texts, _ = chunks(docs, "section", with_title=True)
    openings = [t[:400] for t in rng.sample(texts, 300)]
    cases = [{"text": t, "ids": enc.ids(t)} for t in EDGES + queries + titles + openings]
    Path(out).write_text(json.dumps({"_about": "blink-8M tokenizer ids, add_special_tokens=False, [UNK] kept",
                                     "unk": enc.unk_id, "cases": cases}, ensure_ascii=False) + "\n")
    print(f"{len(cases)} cases -> {out}")


if __name__ == "__main__":
    fire.Fire(main)
