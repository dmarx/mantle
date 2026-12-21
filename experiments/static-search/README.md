# Static-embedding search over a luria record

> **Promoted.** The search this spike chose is mantle's now: the index
> build is `mantle/search/` (`index.py` was `build_site.py`, `models.py`
> was `fetch_models.py`; `corpus.py`, `encoder.py`, `ivf.py`, `layout.py`,
> `rank.py`, `reference.py`), the browser side is `src/search.js` and
> `src/core/`, the BM25 build is `scripts/build-bm25.mjs`, the site check
> is `scripts/check-search.mjs`, and the tests are in `tests/` (ADR-012).
> Names below without a directory are those files. What stays here is
> what the spike measured: this README, `results/`, the evaluation
> harnesses (`evaluate*.py`, `make_vectors.py`, `web/evaluate-bm25.mjs`,
> `web/measure.mjs`), the query set, and the expected answers on
> nucleation (`expected.py`, `web/expected-bm25.mjs`).

Can a static site search record *bodies*, not just titles? This spike
measures retrieval quality, then runs the search in a browser page. It
compares three static embedding models with BM25 on nucleation's record
(14,414 documents, about 66 MB of body text).

A static model is a token table plus a tokenizer, with no transformer. To
embed a text you tokenize it, average its tokens' rows and normalize. That
means a browser would need only the tokenizer and the rows for the query's
tokens. It also means embedding the whole corpus is cheap, which this spike
confirms.

## Run

From this directory, after `pip install -e "../..[test,experiments]"`:

    python -m mantle.search.models         # ~285 MB into the root's models/, pinned revisions
    python -m pytest -q ../..              # encoder.py vs model2vec; corpus cleaning; the rest
    python evaluate.py --db PATH/TO/export.db --out out

For search in the site (see "In the browser" below):

    python evaluate_ivf.py --db PATH/TO/export.db    # cluster/probe sweep -> out/ivf.md
    python evaluate_graph.py --db PATH/TO/export.db  # the link lift -> out/graph.md
    python -m mantle.search.index --db PATH/TO/export.db --out ../../site/search --corpus out/corpus.json
    python write_corpus.py --db PATH/TO/export.db    # out/title-set.json (and out/corpus.json)
    python expected.py --db PATH/TO/export.db        # out/expected.json, from reference.py
    node web/expected-bm25.mjs                       # the BM25 index into site/search/, out/expected-bm25.json
    node web/evaluate-bm25.mjs                       # BM25 quality against bm25s's
    python make_vectors.py --db PATH/TO/export.db    # the root's tests/wordpiece-vectors.json
    (cd ../.. && npm ci && npm test && npm run build)   # tokenizer and ranking; the site
    node ../../scripts/check-search.mjs out/expected.json out/expected-bm25.json
    node web/measure.mjs 3                           # web/results/measure-site-*.json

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

## In the browser

The search runs in mantle's page, as its `#/search` route and a search
bar on every page:
- `src/search.js`: fetching and the search API;
- `src/core/`: WordPiece, query vectors, ranking.

It uses no DuckDB and no WASM: the search is a dot product, so plain JS
over `fetch` is enough. A visit that only searches never starts the site's
DuckDB engine. Results open the site's document pages in the same page, so
the index stays loaded while you browse.

**How a query runs**

1. The whole index downloads once per visit: `clusters.bin`, int8 vectors
   for all 83,712 chunks, 21.8 MB (19.2 MB as Pages compresses it). It
   starts when the search bar is focused or a search page opens, and its
   progress shows inside the search box. A query typed before the index arrives runs
   when it lands.
2. Tokenize in JS (`src/core/wordpiece.js`, a BERT WordPiece). It agrees
   with `tokenizers` on 685 cases: edge cases, plus the record's own queries,
   titles and section openings.
3. Fetch the query tokens' rows from `tokens.bin`, one 260-byte Range
   request each. Average them, normalize.
4. Score every chunk (int8 · query); a doc scores as its best chunk.
5. Rank every document. Fetch the `docs/<k>.json` shards holding the shown
   page's titles.

A query's document scores are kept, so paging and changing options
re-rank without rescoring.

**What a search can ask for** (`src/core/rank.js`; route parameters in
duckdb-views' `src/core/search-route.js`)
- **Pages** of ten, through every document (`page=`).
- **Kind**: only one scheme (`scheme=LIT`).
- **Near a document**: only documents within one or two links of it
  (`near=CODE&hops=1|2`). Links are undirected, since a citation either way
  relates two documents. The bar on a document page offers it as "within 2
  links of CODE".
- **Similar to a document**: the document's own chunks, averaged, are the
  query (`like=CODE`). Document pages link to "Similar documents" and to
  "Similar among its links" (`like` and `near` together).
- **Lift by links**: a document gains 0.3 × the score of its
  best-scoring linked document (`boost=1`). It is off by default; see
  below.

The graph is `edges.bin`: the record's 26,724 stated edges as doc-index
pairs, 214 KB, fetched the first time an option needs it. `codes.json`
(codes and schemes, 234 KB) comes with the index.

**Is the lift worth it?** (`results/graph-boost.md`, by `evaluate_graph.py`)
The same exhaustive search, with the lift at several strengths:

| set | lift | MRR@10 | R@10 | R@50 |
|---|---|---|---|---|
| paraphrase (34) | 0 | 0.474 | 0.588 | 0.882 |
| paraphrase (34) | 0.3 | 0.368 | 0.647 | 0.794 |
| title (600) | 0 | 0.363 | 0.665 | 0.830 |
| title (600) | 0.3 | 0.386 | 0.727 | 0.868 |
| title (600) | 0.5 | 0.387 | 0.742 | 0.867 |

- It helps the larger title set at every strength tried.
- On the paraphrases it brings more targets into the top 10, but drops the
  exact one from first place: a lifted neighbour outranks it.
- These are known-item queries, where a well-linked neighbour counts as a
  miss. For a reader exploring a topic, that neighbour is often what they
  want.
- So the lift is offered, not imposed.

**Checked against the reference.** `index.py` writes the files
(format in `layout.py`). `reference.py` searches them the same way in numpy
(`rank.py`), and `expected.py` writes 191 of its searches to `out/expected.json`: queries,
"similar to" documents, far pages, and each option alone and together.
`scripts/check-search.mjs` runs them through the site and requires the same token ids,
totals, result order, titles and scores (within 1e-9). It passes 191/191,
locally and on Pages.

The index is 31 MB for nucleation:
- `clusters.bin`, 21.8 MB;
- `tokens.bin`, 7.8 MB;
- `vocab.json`, 0.3 MB;
- `codes.json`, 0.2 MB;
- `edges.bin`, 0.2 MB;
- titles, 1 MB in 57 shards.

**What a visitor pays** (`web/results/measure-site-*.json`; the standalone
page this replaced measured the same, in `measure-*-nprobe-default.json`).
Median of 3 visits, on the same emulated 20 Mbps network with 40 ms latency
as duckdb-views. A visit goes straight to a search; "later query" is the
median over ten further queries in the same visit.

| where | first visit, to its first results | later query | its stages: tokens and score / rank and titles | revisit |
|---|---|---|---|---|
| local | 11.3 s, 22,107 KB | 0.22 s, 37 KB | 135 / 64 ms | 0.22 s, 0 KB |
| Pages | 10.1 s, 19,332 KB | 0.33 s, 46 KB | 181 / 95 ms | 0.31 s, 0 KB |

Search is exact: nothing is pruned, so the page returns what the
evaluation measured.

- **The cost is the first visit.** Pages sends `max-age=600` with an ETag,
  so a revisit within ten minutes is served from cache (measured: 0 KB).
  After that it should be revalidated, with a 304 and no body, as long as
  the file hasn't changed. That part is not measured.
- **The index grows linearly with the record**, at 260 bytes per section
  chunk. The ten-times copy duckdb-views measured would be about 220 MB:
  past tolerable, and the point to revisit the clustered layout below.

### The clustered alternative, measured and set aside

`python -m mantle.search.index --clusters 512 --nprobe 16` builds an inverted-file layout:
chunks grouped by k-means, and a query reads only the clusters whose
centroids score best, one Range request each. `search.js` serves such a
build as is (its `nprobe` option; the site searches as built). It was
measured first, on a standalone page since replaced by the site, then set
aside: it makes each query smaller but loses results, and at this size one
download is tolerable.

**What clustering costs** (`results/ivf-sweep.md`, the full sweep).
Overlap@10 is the share of exhaustive search's top 10 that a probed search
keeps. KB is what a query fetches beyond the once-per-visit files.

| clusters | probes | paraphrase overlap | title overlap | KB per query |
|---|---|---|---|---|
| 512 | 8 | 0.756 | 0.665 | ~350 |
| 512 | 16 (default) | 0.853 | 0.745 | ~700 |
| 512 | 32 | 0.924 | 0.822 | ~1,400 |
| 256 | 32 | 0.900 | 0.854 | ~2,900 |
| any | all | 1 | 1 | 21,800 once, then ~40 |

Static-model vectors cluster poorly. Most of a chunk's vector is a common
direction: the mean cosine to the corpus mean is 0.52. That leaves a
query's true neighbours spread over many clusters. Clustering in centred
space (rank-neutral, since q·μ is the same for every chunk) did not help:
overlap was 0.665 against 0.694 at 8 probes. MRR on the 34 paraphrases
moves about 0.05 with the k-means seed alone, so judge cluster settings by
overlap.

**What a visitor paid**, with 512 clusters
(`web/results/measure-*-ivf512-*.json`; same method as above):

| where | probes | cold first query | later query | its stages: tokens / clusters / score + titles | warm revisit |
|---|---|---|---|---|---|
| local | 8 | 1.4 s, 755 KB | 0.40 s, 368 KB | 92 / 194 / 60 ms | 0.13 s, 0 KB |
| local | 16 | 1.4 s, 1,086 KB | 0.51 s, 676 KB | 93 / 313 / 65 ms | 0.24 s, 0 KB |
| local | 32 | 1.9 s, 1,921 KB | 0.70 s, 1,058 KB | 94 / 474 / 67 ms | 0.24 s, 0 KB |
| local | all | 11.9 s, 22,111 KB | 0.25 s, 37 KB | 94 / 12 / 115 ms | 0.28 s, 0 KB |
| Pages | 8 | 1.4 s, 769 KB | 0.50 s, 382 KB | 138 / 236 / 79 ms | 0.13 s, 0 KB |
| Pages | 16 | 1.9 s, 1,104 KB | 0.65 s, 690 KB | 137 / 366 / 88 ms | 0.24 s, 0 KB |
| Pages | 32 | 1.9 s, 1,946 KB | 0.83 s, 1,077 KB | 135 / 517 / 87 ms | 0.26 s, 0 KB |
| Pages | all | 11.0 s, 19,442 KB | 0.31 s, 46 KB | 134 / 11 / 129 ms | 0.88 s, 0 KB |

- **Cost grows slowly with the record.** A query's cost is its token rows
  plus `nprobe` clusters. With the cluster count growing as √N, a cluster
  holds √N chunks, so per-query bytes grow as √N. That is the reason to
  return to this layout when a record outgrows one download.

**Traps**
- **Ranges of one URL are fetched one at a time.** Chromium let only one
  Range request per URL proceed: eight 260-byte token rows took 520 ms.
  Each range now has a URL of its own (`tokens.bin?t=<id>`,
  `clusters.bin?c=<cluster>`); Pages ignores the query string. A later query
  went from 1.25 s to 0.5 s locally, and from 1.75 s to 0.65 s on Pages.
  Because a URL always asks for the same range, the disk cache still serves
  a revisit. The duckdb-views engine's Parquet ranges share URLs too.
- **A server that ignores Range would send the whole file.** The page treats
  any answer other than 206 as an error, not as data.

**Candidates for a better clustered index** (not tried):
- assign each chunk to its two nearest clusters (twice the storage, better
  recall per probe);
- a coarse pass over a smaller code, such as PCA-64 or binary, fetched whole
  once, then exact rescoring of the candidates' clusters;
- a model whose vectors cluster better;

## Keyword search (BM25)

The site's search bar has two engines: **Blink8M** (by meaning, the
default, above) and **BM25** (by keyword), as `engine=bm25` in the route.
Numbers are in `results/bm25.md`.

- **One text pipeline, built in Node.** `src/core/bm25.js` turns text
  into terms: runs of two or more Unicode letters or digits, lowercased,
  stemmed by `porter2.js`. `scripts/build-bm25.mjs` builds the index with those
  functions, so a document's terms and a query's come from the same code.
  Python only cleans the text (`write_corpus.py`, the cleaning `corpus.py`
  does for Blink8M), which a query never goes through.
- **The stemmer is written here,** from the Snowball English description.
  It agrees with PyStemmer on all but 4 of the record's 80,382 words.
- **Scoring** is Lucene's BM25 as `bm25s` computes it, over whole
  documents (title, summary, body). On the title set it scores MRR 0.522
  against bm25s's 0.521.
- **Layout.** The postings are cut into 1,024 shards by a hash of the
  term (8.1 MB in all). A query fetches `bm25.json` and the document
  lengths once (66 KB), then one shard per term by Range request. A first
  search costs about 177 KB and half a second; it never waits for the
  22 MB Blink8M index.
- **Options.** Kind and "within links of" apply as for Blink8M. "Similar"
  and "Lift by links" are Blink8M's: similarity is a vector, and the lift
  was evaluated on Blink8M's scores only.
- **A word the record never uses in any form finds nothing,** as with
  any keyword search. A stem it does use is found from any form of it
  (`attaching` finds `attached`).

## Not covered

- A clustered index that keeps quality at a few hundred KB a query, for
  records too large to download (see the candidates above).
- Fusing the two engines' rankings in the site; the spike's RRF result
  (above) argues for a score-based fusion if anything.
- Building the Blink8M index in Node too, with `wordpiece.js`, as BM25's
  is. Today Python builds it and the JS tokenizer is checked against
  `tokenizers` on 685 cases.
- Fusions other than RRF; rerankers; MTEB's transformer models.
- A query set written by someone other than the spike's author, or drawn
  from real search logs.
