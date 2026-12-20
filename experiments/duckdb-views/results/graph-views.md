# Graph views as queries (2026-12-20)

The spike behind [ADR-010](../../../record/decisions.d/ADR-010.md): luria's chains and pattern outlines compiled to SQL
(`graph_sql.py`), run on demand in DuckDB-WASM, and laid out
(`src/core/graph-layout.js`) to the markdown luria commits for the same
views. nucleation at b2d8b8e0c, exported with luria 2.2.0; its committed
pages render clean under the same luria (`luria index --verify`), so they
are a fair oracle.

## Against luria's pages

`node check-graph.mjs --data site/data --record ../../../dmarx/nucleation`
runs each view's SQL in DuckDB-WASM 1.1.1 (the page's build, under Node)
over the files the page is served, lays it out with links relative to the
page's output path, and compares it with luria's file, line by line.
luria's GENERATED marker is skipped, and a blurb's bare codes are linked as
`luria link --fix` links them.

| View | luria's page | Lines | Result | Rows | Query (WASM, Node) |
|---|---|---|---|---|---|
| lineage (LIT, `extends`+`corrects`, sibling `compared_against`, by `tags`) | docs/lineage.md | 1,519 | identical | 329 | 236 ms |
| theory (THEORY, by `tags`) | docs/theory-lines.md | 2,971 | identical | 558 | 124 ms |
| argument (CLAIM, `rests_on` + pattern `argued_from`, by `line`) | docs/argument-lines.md | 1,799 | identical but 2 lines, a cycle | 1,365 | 199 ms |
| revisions (CLAIM, pattern `supersedes_claim`) | docs/revisions.md | 121 | identical | 54 | 82 ms |
| term-revisions (TERM, `supersedes`) | docs/term-revisions.md | 53 | identical | 25 | 73 ms |
| argued_for + argued_for_undercut (outline) | docs/arguments-by-conclusion.md | 681 | identical | 672 | 115 ms |

The two lines are CLAIM-847 and CLAIM-848. ARG-130 concludes CLAIM-847 and
rests on CLAIM-848, and CLAIM-848 rests on CLAIM-847, so each comes before
the other. luria's lint reports it. luria renders the pair at depths 3 and
4: its `_depths` relaxes once per member of the line, and the cycle gains a
level each pass. The SQL bounds the walk by the line's size and renders
both at depth 2. Neither depth means anything. The check names lines whose
only difference is a cycle member's indentation, and fails on anything
else.

**Fired before trusted.** With one `extends` edge dropped from the edges
file, lineage differs at 301 lines. With one argument's status changed,
the outline differs at its line. Both runs exit 1.

**The page runs what Node runs.** `check-graph.mjs --url` opens each view in
Chromium and compares the markdown the page rendered with the markdown Node
renders from the same files, with the page's links. All six are the same,
locally and on Pages.

## What it costs

The queries read three files, loaded whole on the first graph view of a
visit: `graph.nodes.parquet` 563 KB (code, scheme, title, status, path),
`graph.edges.parquet` 125 KB, and `graph.vals.parquet` 136 KB (only the
fields the views read). That is 824 KB, which grows with the record, not
with the page.

In the page, after the engine is up, each view's query took 67–331 ms. The
first graph view of a visit costs what a first list does, plus the 824 KB
(round 5 in the README).

At ten copies of the record, the six queries took 0.4–1.2 s in the same WASM
build under Node. The files were 1.5 MB, but the copies are duplicates,
which compress far better than ten times as much real record would.

## What the compiler had to learn

- **A hop is a join, not a correlated `EXISTS`.** The first version wrote
  each hop as `EXISTS (SELECT 1 FROM held …)`. On `argued_from`, a
  three-node pattern, that took 4.4 s natively and ran DuckDB-WASM out of
  memory. As a `held` row in the FROM list, with equalities, it took 38 ms.
- **Components by label propagation, not closure.** The reachability
  closure of the argument chain's largest line (1,131 claims) is 1.28M rows.
  Propagating each node's least label, and keeping only labels that
  improve, is 10k.
- **DuckDB-WASM 1.1.1 does not deduplicate `UNION` in a non-recursive CTE
  under `WITH RECURSIVE`**: `WITH RECURSIVE t AS (SELECT 1 UNION SELECT 1)`
  has two rows, where native DuckDB 2.0.1 has one. Every set the compiler
  builds is `SELECT DISTINCT … UNION ALL …`; the recursive CTEs keep
  `UNION`, which deduplicates there.
- **`x IN (SELECT …) OR x IN (SELECT …)` in the final select** took 54 s in
  WASM. A join against the union of both sets takes milliseconds.

## Not compiled, and refused by name

Variable-length hops, `CITES` hops, inline comparisons (`WHERE r.status IN
retired`), and label alternations (`(r:LIT|NOTE|…)`). nucleation's report
patterns use them; none of its pages do. A `layout: table` pattern page is
not laid out yet. The Jinja templates a record writes for itself (the map
of a line, the dialectic, the current account) are not touched: each needs
a query and a named layout before it can move.
