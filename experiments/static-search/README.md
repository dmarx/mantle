# Static-embedding search over a luria record

Can a static site search record *bodies*, not just titles? This spike
measures the retrieval quality first and leaves the browser for later. It
compares three static embedding models with BM25 on nucleation's record
(14,414 documents, about 66 MB of body text).

A static model is a token table plus a tokenizer, with no transformer. To
embed a text you tokenize it, average its tokens' rows and normalize. That
means a browser would need only the tokenizer and the rows for the query's
tokens. It also means embedding the whole corpus is cheap, which this spike
confirms.

## Run

    pip install -r requirements.txt
    python fetch_models.py                 # ~285 MB into ./models, pinned revisions
    python -m pytest -q                    # encoder.py vs model2vec; corpus cleaning
    python evaluate.py --db PATH/TO/export.db --out out

`--db` is a `luria export` database. `out/` gets `metrics.json`,
`ranks.json` and `report.md`, which lists each query's rank and the top three
results for every method.

## What is compared

- **Models** (MIT, all WordPiece with BertNormalizer):
  - `minishlab/blink-8M`: 30k × 256.
  - `minishlab/potion-retrieval-32M`: 63k × 512, also cut to 256.
  - `erikkaum/lattice-retrieval`: 30k × 1024, Matryoshka, also cut to 256.
- **`encoder.py`** reimplements both reference encoders in about 40 lines:
  - model2vec drops `[UNK]` and truncates at the config's `max_length`.
  - sentence-transformers `StaticEmbedding` (lattice) keeps `[UNK]` and does
    not truncate.
  - Tests check it against model2vec to 1e-5.
- **Units:**
  - `doc`: one vector per document.
  - `section`: one vector per heading section, with windows of 300 words
    overlapping by 50 and the title prefixed. That makes 83,712 chunks. A
    document scores as its best chunk.
- **Precision:**
  - f32.
  - int8, with a scale per dimension.
  - binary: the sign, scored against the float query.
- **Baseline:** BM25 (`bm25s`, English stemmer).
- **Hybrid:** reciprocal rank fusion of BM25 with a static model (k=60, depth
  100).
- **Query sets** (known-item: one target per query):
  - *paraphrase*: 34 queries in `queries.json`, written to describe a
    sampled document without reusing its title's words. The spike's author
    wrote them, so n is small and they carry the author's bias.
  - *title*: 600 sampled titles, used as queries. Documents whose body
    contains their own title, and documents under 60 words, are excluded.
    This set favours lexical matching by construction.

## Results (nucleation, 2026-12-20)

MRR@10 (R@10 in brackets):

| unit | set | BM25 | blink-8M/256 | potion/256 | lattice/256 | lattice/1024 | BM25+blink | BM25+lattice |
|---|---|---|---|---|---|---|---|---|
| doc | paraphrase | 0.294 (0.56) | 0.343 (0.50) | 0.335 (0.53) | 0.393 (0.62) | 0.402 (0.59) | 0.322 (0.62) | 0.360 (0.56) |
| doc | title | **0.521 (0.84)** | 0.395 (0.67) | 0.342 (0.57) | 0.372 (0.65) | 0.405 (0.69) | 0.481 (0.78) | 0.480 (0.79) |
| section | paraphrase | 0.354 (0.62) | **0.474 (0.59)** | 0.412 (0.65) | 0.429 (0.74) | 0.433 (0.74) | 0.401 (0.74) | 0.414 (0.74) |
| section | title | 0.465 (0.83) | 0.364 (0.67) | 0.335 (0.61) | 0.362 (0.65) | 0.379 (0.69) | 0.446 (0.78) | 0.434 (0.79) |

Head to head, per query (BM25 better / static better / tie), section index:

| set | BM25 vs blink | BM25 vs lattice/256 |
|---|---|---|
| paraphrase (34) | 12 / 13 / 9 | 9 / 16 / 9 |
| title (600) | 287 / 130 / 183 | 286 / 132 / 182 |

Precision, blink-8M/256 sections (index size; MRR on paraphrase / title):

| precision | MB | paraphrase | title |
|---|---|---|---|
| f32 | 85.7 | 0.474 | 0.364 |
| int8 | 21.4 | 0.474 | 0.364 |
| binary | 2.7 | 0.314 | 0.302 |

Cost: embedding all 83,712 section chunks (11.6M words) takes 11–25 s per
model on one CPU thread. BM25 indexes them in 8 s.

## What this says

- **No method wins outright, and the paraphrase set is too small to rank the
  models.**
  - On titles, BM25 clearly beats every static model: 0.47–0.52 against
    0.34–0.41, and it ranks the target higher on more than twice as many
    queries.
  - On paraphrases the static models lead: blink sections 0.474 against
    BM25's 0.354. But with 34 queries the per-query split is 12/13/9, close
    to even. One or two queries move the MRR by 0.03.
- **The methods fail on different queries, but RRF doesn't combine their
  strengths.** The hybrid always lands between its two inputs. It gains
  recall@10 on paraphrases (0.74), but never the best MRR on either set.
  RRF gives equal weight to a confident lexical hit and a vague semantic
  neighbour. A weighted or score-based fusion might do better, but this
  spike doesn't test one.
- **Sections beat whole documents for static models.** Averaging over a
  478-word median body blurs the vector. For BM25, sections help on
  paraphrases and hurt on titles.
- **Dimensions and the larger model buy little.** lattice/1024 is within
  0.01–0.03 of lattice/256 at four times the size. potion-retrieval-32M is
  never the best.
- **int8 costs nothing; binary costs a lot.** A 256-dimension int8 section
  index is 21 MB for this record: about 260 bytes per chunk, plus codes.
- **Embedding is not a bottleneck.** A full rebuild takes under half a
  minute, so incremental reuse of vectors isn't worth its complexity.
- **Common failures:**
  - Several misses are near-duplicates. The target is one of a LIT, its NOTE
    and THEORYs drawn from the same paper, and a sibling ranks first (for
    example THEORY-1030 behind THEORY-1011). Known-item scoring counts that
    as a failure, but a reader might not.
  - Both miss short abstract queries ("suspending constitutional rules in a
    crisis").

## Not covered

- The browser side:
  - a JS WordPiece tokenizer checked against `tokenizers`;
  - fetching only the query tokens' rows;
  - scoring int8 shards in DuckDB-WASM or plain JS;
  - per-query transfer and latency.
- Sharded lexical search (a per-term posting list fetched on demand), which
  the title results suggest deserves the same treatment.
- Fusions other than RRF; rerankers; MTEB's transformer models.
- A query set written by someone other than the spike's author, or drawn
  from real search logs.
