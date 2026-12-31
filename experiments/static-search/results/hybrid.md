# The hybrid engine on nucleation (2026-12-31)

`web/evaluate-hybrid.mjs`, over <https://dmarx.github.io/nucleation/search/>:
14,735 documents, the 34 paraphrase queries of `queries.json`, through
`src/search.js` as the page runs it.

| engine | MRR@10 | R@1 | R@10 |
|---|---|---|---|
| blink8m | 0.474 | 0.412 | 0.588 |
| bm25 | 0.320 | 0.235 | 0.529 |
| hybrid | 0.413 | 0.324 | 0.676 |

Of the 34 targets, hybrid has five in its first ten that blink8m doesn't,
and blink8m two that hybrid doesn't. Hybrid has five that bm25 doesn't, and
bm25 none that hybrid doesn't. With 34 queries these are small differences.
The title set isn't rerun: a published index holds the titles it would
search for.
