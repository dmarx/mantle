---
status: Proposed
title: 'Search has a third engine, hybrid: the rankings by meaning and by keyword, merged by reciprocal rank'
version: 1
tags:
- product
date: '2026-12-31'
influenced_by:
- ADR-024
summary: >-
  A third search engine, `hybrid`, ranks the record by meaning (Blink8M) and
  by keyword (BM25) and merges the two by reciprocal rank fusion, k = 60. It
  is offered by the site's search bar and by the record server, from the one
  implementation. On nucleation's 34 paraphrase queries it has the target in
  its first ten more often than either engine, and first less often than
  Blink8M, which stays the default. Rejected: making it the default, adding up
  the engines' scores, and cutting each ranking at a depth.
---

# ADR-tmp71ahx: Search has a third engine, hybrid: the rankings by meaning and by keyword, merged by reciprocal rank

## Context

Search offers two engines and a reader picks one. Each finds what the other
misses: by meaning when the words differ, by keyword when a rare term matters.
Someone who doesn't know which they need has to run both and compare.

[ADR-024](ADR-024.md) left a hybrid out of the record server because the site had none, and said
where one would belong if wanted: in `src/search.js` and on the site first. The
owner asked for it on 2026-12-31: "just add a third 'hybrid' search option",
merging results with "that inverse rank sum trick".

## Decision

- **`engine=hybrid` is a third engine**, in the search bar, the address and
  the record server's `search`, from the one implementation
  ([DP-008](../principles.d/DP-008.md)).
- **It is reciprocal rank fusion.** A document scores the sum of 1 / (60 + its
  rank) over the two rankings; one that BM25 doesn't rank gets Blink8M's part
  alone. 60 is the value `experiments/static-search` measured.
- **The whole record is ranked and fused before any filter**, so a filter
  narrows the results and never reorders them.
- **"Similar to" and the lift by links stay Blink8M's.** Asked of hybrid, they
  are refused by name, as for BM25 ([DP-007](../principles.d/DP-007.md)).
- **Blink8M stays the default.**

## Alternatives considered

- **Hybrid as the default.** It has the target first less often than Blink8M
  (below), and a keyword search alone needn't download the vector index, which
  hybrid does. 34 queries are too few to change what every reader gets.
- **Adding up the engines' scores.** A cosine and a BM25 score share no scale,
  so they would need normalizing, with a weight to tune and little to tune it on.
- **Cutting each ranking at a depth** (100, as the experiment did). A search
  pages through every document and filters narrow it, so a cut would drop
  results a filter should keep.

## Consequences

On nucleation's 34 paraphrase queries, through the page's own code
(`experiments/static-search/results/hybrid.md`):

| engine | MRR@10 | R@1 | R@10 |
|---|---|---|---|
| blink8m | 0.474 | 0.412 | 0.588 |
| bm25 | 0.320 | 0.235 | 0.529 |
| hybrid | 0.413 | 0.324 | 0.676 |

So hybrid is for having the right document on the first page, and Blink8M for
having it at the top. It fetches what both engines fetch. Its scores say only
where a document came in the two rankings, so they are not comparable with
another engine's.
