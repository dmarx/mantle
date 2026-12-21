<!-- experiments/duckdb-views/README.md -->
# Spike: any record page, rendered in the browser by DuckDB-WASM over sharded Parquet

> **Promoted.** What this spike built is mantle now: the page is `src/`,
> the data build is the `mantle` package (`mantle/record_meta.py`,
> `views.py`, `make_data.py`, `graph_sql.py`, `graph_data.py`), the build
> and check scripts are in `scripts/`, the tests in `tests/`
> (ADR-012). Names below without a directory are those files. What
> stays here is what the spike measured: this README, `results/`,
> `measure.mjs`, and nucleation's `views.yaml`.

**Question.** Can every page of a record be rendered on demand in the
browser, from a few data files on GitHub Pages, without rendering pages
ahead of time, and with a bounded payload per page (ADR-001's R3)? The
test case is nucleation: its literature view, the page a browser comes
closest to falling over on, and every one of its 14,414 documents.

**Answer.** Yes. Rows show 5.9–6.5 s into a first visit on Pages, and the
cost doesn't depend on the record's size: 8.1–8.2 MB, almost all of it the
engine. After that, each page costs 30–440 KB and 0.2–0.8 s, the same
at 1× and 10× the record.
- Nothing is rendered ahead of time. A document page is a query: its
  markdown body and fields rendered in the browser, with its links in both
  directions.
- The build writes 322 Parquet files, 75 MB, for nucleation's documents,
  links, a list view of each of its 16 schemes, and its graph views (98
  files and 54 MB when only the literature had a view). Storage grows with the record and with
  each declared sort and filter, linearly, but not with the number of
  pages.

The same code builds mantle's own record site (ADR-011), published at
<https://dmarx.github.io/mantle/> by `scripts/build-site.sh`.

The nucleation copy was at <https://dmarx.github.io/mantle/duckdb-views/>,
deployed from the `gh-pages` branch. A repository has one Pages site, so
it is not served while `main`'s workflow publishes the record site.
`?data=data10` serves a copy ten times larger, but only the shards the
measured routes read (see `data10/README.txt`).

Routes:
- `#/list`: Browse, every view (needs only the manifest, not DuckDB)
- `#/list/LEAD?sort=priority&dir=desc&page=2&urgency=high`: a view, with
  at most one filter, named by its field
- `#/literature?…`: the LIT view, the site's first route, kept so its links
  still work
- `#/doc/LIT-001`, for any document of any scheme
- `#/graph/argument`: a graph view (a chain or a pattern outline), run on
  demand (ADR-010, below)
- `#/search?q=…`, with `engine=bm25`, `scheme=`, `boost=1`,
  `near=CODE&hops=1|2`, `like=CODE` and `page=`: search (below)

## Semantic search

Every page has a search bar, and `#/search` searches the record's bodies.
The bar chooses the engine: **Blink8M**, by meaning (the blink-8M static
model; the default), or **BM25**, by keyword. The search is
static-search's (`../static-search`, whose README has the method, the
quality and the costs); the page bundles `src/search.js` and serves the
indexes from `site/search/`.
- A BM25 search fetches about 177 KB the first time, and never the Blink8M
  index. "Similar" and "Lift by links" are Blink8M's.
- The Blink8M index (22 MB) downloads once per visit, the first time the
  bar is focused with Blink8M chosen, or a Blink8M search page opens. Its
  progress shows inside the search box, so the page below never moves.
- A search that takes more than a quarter second shows a spinner in the
  box too. Paging is faster than that, so it shows nothing.
- A visit that only searches never starts DuckDB. The engine starts the
  first time a list, document or graph page is shown.
- Results page through every document, ten at a time. They can be limited
  to a kind, or to documents within one or two links of a document, and
  lifted by their links' scores.
- A document page links to "Similar documents" and "Similar among its
  links". Its search bar can search within two links of it.
- Results open document pages here, so the index stays loaded while you
  browse.

Round 3 was measured before search joined the site. Rounds 4 and 5 were
measured with it, with the engine starting on the first list, document or
graph page rather than at load, and found the same costs.

## Views from configuration

Every scheme of the record is a list view, declared in `views.yaml` and
resolved by `views.py`. `default` applies to every scheme, and an entry
under `schemes` replaces any of its keys for one:
- `columns`: what the table shows; `code` and `title` link to the
  document.
- `sorts`: the orders offered. A column header sorts when its column is
  one; `code` sorts by number.
- `filters`: single-valued vocabulary fields (CLAIM's `role`, LEAD's
  `urgency`), one at a time.

What a view is called and what its values mean is the record's, not the
config's: `record_meta.py` reads each scheme's title and blurb, each
vocabulary's values in declared order with their labels and meanings, and
each field's default. It uses luria's own loader, and stands in for what
`luria export` doesn't carry yet. So:
- vocabulary fields sort in the record's order (Active before Superseded,
  high before low), integers as numbers, anything else as text;
- a field a document leaves out has its declared default (LEAD's
  `priority` is 50 unset, so 460 leads sort mid-list, not last);
- the list shows a legend of what the values mean, as luria's index does.

A name a scheme's own entry uses must be a document column, a field the
scheme declares, or one its documents carry, or the build stops and names
it. A `default` name a scheme lacks is left out of that scheme and logged
(EXEC's documents have no summary).

**Cost.** Each sort is a copy of the view's rows and each filter a further
copy per sort, so a filter is declared where it's worth it. With
nucleation's `views.yaml`, the views take 261 files and 32 MB. Summaries
are most of it: LIT, THEORY and NOTE are 25 MB. At 10× the whole build is
2,211 files and 642 MB, against 930 and 489 MB for the literature view
alone, which brings Pages' 1 GB limit closer.

`results/views-survey.md` checks the config against every view nucleation
declares. It covers the scheme indexes and none of the views the project
wrote for itself: those need many-valued filters, fixed predicates and
compound sorts, or are walks over links.

## Graph views: a query and a layout (ADR-010)

Views that follow links (luria's chains and pattern outlines) are compiled
to SQL at build time and run when a visitor opens one (`#/graph/<name>`,
listed under Browse). Nothing about them is precomputed.
- `record_meta.py` also writes each reference's converse, each chain's
  declaration, and each pattern's parse tree as luria's parser produced it.
- `graph_sql.py` compiles a chain or an outline page to one SQL statement
  over `nodes`, `edges` and `vals`. A relation is read from either side, a
  pattern is a join, and a chain is recursion: components, depth, each step
  under its deepest parent, and reading order. What it doesn't compile is
  refused by name.
- `graph_data.py` writes the three files those tables are
  (`graph.*.parquet`, 824 KB for nucleation), runs every view's SQL once to
  fail the build rather than the page, and puts the SQL in the manifest.
- `src/core/graph-layout.js` turns rows into the markdown luria writes for
  the same view. The page renders that markdown and shows the SQL beneath
  it.

`check-graph.mjs` checks it two ways. Against luria's committed pages, it
runs the SQL in the page's own DuckDB-WASM build under Node and compares
line by line. All six of nucleation's pages match (7,144 lines), but for two
lines that indent a cycle's members. Against the page (`--url`), every view
must render the markdown Node does. `results/graph-views.md` has the
details, the cycle, and what the compiler had to learn.

```bash
node scripts/check-graph.mjs --data site/data --record PATH/TO/nucleation
node scripts/check-graph.mjs --data site/data --url http://localhost:8000/
```

## How a page stays bounded

Every query is answered by Parquet row-group statistics (min/max), from a
file of bounded size, chosen from the route alone:

- **A document page is `code = ?`** in `documents.<k>.parquet`, where `k` is
  `fnv1a(code) % shards`, plus `doc = ?` in `links.<k>.parquet`.
  - The links file holds every edge twice, once from each end, with the
    other end's title. So "Linked from" is computed by the reader, and no
    source stores it.
  - A shard is about 500 documents, in row groups of 32.
- **A list page is `rank BETWEEN a AND b`** in a copy of the view's rows
  sorted that way, cut into shards of 1,000 ranks; a page reads one or two
  shards.
  - A filter reads a second copy, ranked by the filter's field first,
    starting from its value's first rank (`offset` in `manifest.json`).
  - A descending page reads the ascending ranks backwards, so nothing is
    stored twice for direction.
- **Each footer is bounded, because each shard is.** A first read of a
  file fetches its footer whole, and a footer lists every row group. With
  one file per table, the documents footer was 2.7 MB at 10×, paid on the
  first document page.
- **Statistics are written only for the columns queries filter by.**
  pyarrow's default puts every column's min/max in the footer, which for
  bodies is most of their text: one file's footer was 3.3 MB.

## Markdown

`src/core/markdown.js` (markdown-it 15.1.1, unit-tested) renders a body,
and each frontmatter value inline, in the browser.

- **Safe to set as `innerHTML`.**
  - Raw HTML is parsed but never rendered. An HTML comment is dropped,
    since in a record it's a directive to luria (`<!-- pattern-ok-file:
    … -->`), not content. Any other HTML is shown escaped.
  - markdown-it refuses `javascript:` links.
- **A link to a code's file works from any frame.** `luria link --fix`
  resolves `../../record/decisions.d/ADR-018.md` for the frame of a
  generated view. The renderer reads only the file name, so the link routes
  to `#/doc/ADR-018` wherever the body is shown. nucleation's bodies hold
  155,085 such links.
- **A bare code of a known scheme is linked**, as luria reads a citation. A
  code in backticks is a mention and stays text. The schemes come from
  `manifest.json`.
- **An external link opens in a new tab.** Any other relative link or image
  names a file this site doesn't publish. It's shown as text that says so,
  and never fetched.
- **The page takes its title from the body** when the body opens with its
  own `#` heading, as nucleation's bodies do.
- **The header's fields aren't listed again** (number, status, date,
  version).

Every body and field of nucleation's 14,414 documents, rendered in Node:
- none fails;
- no raw tag survives;
- the only escaped comments are the three inside code spans;
- 87 links or images are marked unpublished;
- rendering takes 0.28 ms median, 2.0 ms at p99 and 10 ms at worst.

markdown-it adds about 44 KB gzipped to `app.js`, which is now 98 KB.

## What it is

- **`record_meta.py`** (tested on mantle's own record) writes what the
  record's configuration says its schemes are, for the views.
- **`views.py`** (unit-tested) resolves `views.yaml` against the record:
  each view's columns, sorts and filters, and the SQL each sorts by.
- **`make_data.py`** turns a `luria export` database and that metadata into
  the shards and `manifest.json` (page size, shard sizes, and each view
  with its filters' values, counts and offsets). `--copies N` writes the
  whole record N times over, for the scale test.
- **`src/core/view.js`** (unit-tested, no DOM) holds the routes, the shard
  hash, and the queries. Each query names the shard files it reads. The
  hash is checked against `make_data.py`'s by shared vectors
  (`tests/fnv1a-vectors.json`, read by both test suites).
- **`src/engine.js`** starts DuckDB-WASM behind a capability probe
  (ADR-008).
  - It registers each shard by URL the first time a query names it.
  - It fetches the Parquet extension from the site, not from
    `extensions.duckdb.org`. `build.mjs` pins those files by sha256 and
    fetches them at build; they're never committed.
- **`src/main.js`** is the page.
  - It declares `data-render-state` on `<main>`, and writes every failure
    into the page in place of the route before it.
  - A route renders off-screen and replaces the page only if it is still
    the current route.
  - Bodies and fields go through `src/core/markdown.js`.
  - `src/core/search-route.js` (unit-tested) reads and writes the search
    route.
- **`serve.mjs`** is a local server that behaves the way Pages does where it
  matters here: 206 ranges, `max-age=600` with an ETag, and gzip. It can
  tally bytes per path.
- **`measure.mjs`** runs each target on one emulated network: 40 ms latency,
  20 Mbit/s down. It takes the median of 3 cold visits, each in a fresh
  profile, then the next page in the same visit, then a warm visit in the
  same profile.

From the repository root, with `pip install -e .` and `npm ci`:

```
python -m mantle.record_meta --root PATH/TO/nucleation --out build/record-meta.json
python -m mantle.make_data --db nuc.db --meta build/record-meta.json --views experiments/duckdb-views/views.yaml
python -m mantle.make_data --db nuc.db --meta build/record-meta.json --views experiments/duckdb-views/views.yaml --out site/data10 --copies 10
npm run build
SKIP_QUARTZ=1 node experiments/duckdb-views/measure.mjs 3
```

## Results, round 5: graph views (2026-12-20, median of 3, on Pages)

From `results/measure-graph-live.json`, which re-measured Browse and a
document as controls; the local run (`measure-graph-local.json`) agrees to
within a second.

| First page | Cold, to rendered | Warm | Cold transfer | Next page in the visit | Next page's transfer |
|---|---|---|---|---|---|
| Lines of argument, `#/graph/argument` (1,799 lines) | 7.9 s | 2.0 s | 8.86 MB | lines of work: 0.18 s | 0 KB |
| Arguments by conclusion, `#/graph/argued_for` | 7.9 s | 2.3 s | 8.86 MB | a document: 0.83 s | 436 KB |
| Control: a document, `#/doc/ADR-065` | 6.4 s | 1.3 s | 8.19 MB | another document: 0.94 s | 436 KB |

A graph view costs a document's first visit plus the graph files (0.67 MB
on the wire) and its query. After that, another graph view costs only its
query: lines of work was 0.18 s with no bytes fetched.

## Results, round 4: a view per scheme (2026-12-20, median of 3, on Pages)

From `results/measure-views-live.json`; the local run
(`measure-views-local.json`) agrees. Same routes as round 3 (`#/literature`
is now the LIT view), plus Browse.

| First page | Cold, to rows | Warm | Cold transfer | Next page in the visit | Next page's transfer |
|---|---|---|---|---|---|
| Browse, `#/list` | 0.30 s | 0.08 s | 0.12 MB | LEAD, high urgency, by priority: 5.6 s (the engine starts) | 7.96 MB |
| List, 1×, number order | 6.4 s | 1.8 s | 8.17 MB | a document: 0.64 s | 133 KB |
| List, 10×, title order | 5.9 s | 1.8 s | 8.08 MB | descending page 400: 0.22 s | 31 KB |
| Document, 1× | 6.4 s | 1.8 s | 8.18 MB | another document: 0.80 s | 436 KB |
| Document, 10× | 6.4 s | 1.4 s | 8.17 MB | another document: 0.65 s | 152 KB |

A page of a view costs what a page of the literature list did: the
mechanism is the same rank range, in a file named for its view. Browse is
the one page that needs no engine.

## Results, round 3: engine first, sharded (2026-12-20, median of 3, on Pages)

From `results/measure-sharded-live.json`; the local run
(`measure-sharded-local.json`) agrees on bytes. Cold times agree within about 10%; next-page times run 10–40% slower on Pages, which has real latency per range request.

| First page | Cold, to rows | Warm | Cold transfer | Next page in the visit | Next page's transfer |
|---|---|---|---|---|---|
| List, 1×, number order | 6.5 s | 1.8 s | 8.15 MB | a document: 0.64 s | 133 KB |
| List, 10×, title order | 5.9 s | 1.4 s | 8.07 MB | descending page 400: 0.22 s | 31 KB |
| Document, 1× | 6.4 s | 1.9 s | 8.16 MB | another document: 0.81 s | 436 KB |
| Document, 10× | 6.5 s | 1.8 s | 8.15 MB | another document: 0.63 s | 152 KB |
| Quartz, `docs/literature/readme` (round 1) | 36.0 s | 28.6 s | 37.62 MB | — | — |

- **A first visit is the engine.** That's 7.11 MB of wasm, 0.70 MB of
  Parquet extension and 0.19 MB of worker. The page's script is 0.10 MB,
  and the data for the first page about 100 KB.
- **A warm visit transfers nothing.** Its 1.4–1.9 s is instantiating the
  engine.
- **A page's cost depends on its row group, not on the record.** A
  document page reads its document's row group of 32 bodies and its links
  row group. Long bodies make some groups larger: CLAIM-1200's costs
  436 KB. Smaller document row groups would trade more requests for fewer
  bytes; that wasn't tried.
- **The 10× title page's transfer is flattered.** Copies sort next to each
  other by title and compress against each other. The 10× document pages
  are not flattered, because hash shards scatter copies.
- **Turning off DuckDB's read-ahead** (`?io=direct`) saved 10–60 KB a page,
  so the default stays.
- **Storage:**
  - 1×: 98 files, 54 MB. Documents are 39 MB of that, the literature
    view's eight copies (four sorts, each also by status) 13 MB, and links
    2.5 MB.
  - 10×: 930 files, 489 MB. Pages caps a site at 1 GB, so a record about
    20 times nucleation's size would need another host or fewer copies.
  - Each further declared sort adds two copies of its view's rows, not one
    file per page.

## Earlier rounds

- **Round 1: one Parquet file per table, at commit b3396a4.** Results are
  in `results/measure-live.json` and `results/measure-local.json`.
  - The cold cost was similar: 6.4 s, 8.5 MB.
  - It wasn't bounded: sorting and filtering scanned an index of every
    row, and each file's footer grew with the record.
  - It also found the traps listed below.
- **Round 2: precomputed JSON pages per sort × filter, with the engine only
  for search.** Results are in `results/measure-precomputed-*.json`.
  - A page cost 0.41 s and about 28 KB cold.
  - It covered one list view and no document pages. Extended to the whole
    record, it would have meant tens of thousands of files: 716 for one
    view at 1×, 6,976 at 10×.
  - That is what the owner asked to avoid. The idea is dropped; what
    carried over is the self-hosted extension and the reversed
    descending order.

## Traps

1. **Pages gzips `.wasm`**, so the engine costs 7.1 MB, not 35.7 MB.
2. **Pages also gzips `.parquet`, and that does no harm.** A browser asks
   for no compression on a range request, so it gets the real bytes. curl
   asking for gzip gets a range of the gzipped bytes, which misleads.
3. **`ORDER BY … LIMIT 50` reads every column of every row.**
4. **DuckDB prunes row groups by min/max, not by the values of an `IN`
   list.** So the queries here are ranges or single values.
5. **DuckDB's Parquet writer rounds row groups up to 2,048 rows.** pyarrow
   writes the size asked for.
6. **pyarrow writes statistics for every column by default**, and a footer
   full of body text is paid on the first read.
7. **A single file's footer grows with the record**, however well its row
   groups prune. Shard it.
8. **DuckDB-WASM 1.29.0 asks for
   `<repository>/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm`.**
   `SET custom_extension_repository` points it at the site.
9. **Playwright's default contexts cache in memory only.** Measure warm
   visits with a persistent profile.
10. **In DuckDB-WASM 1.1.1, `UNION` in a non-recursive CTE under
    `WITH RECURSIVE` keeps duplicates.** Write `SELECT DISTINCT … UNION ALL`.
11. **A correlated `EXISTS` per pattern hop** ran the engine out of memory;
    the same hop as a join on equalities takes milliseconds. So did
    `x IN (…) OR x IN (…)`, which took 54 s until it became a join.
12. **DuckDB-WASM forgets a URL-registered file it failed to open.** A
    later query naming it finds nothing ("No files found that match the
    pattern"), and neither message says the server answered 404. A failed
    query drops its files to register them afresh, and asks the server what
    it answered (`src/core/fetch-failure.js`).
13. **`views.yaml` describes one record.** The one here names nucleation's
    schemes, and `views.py` refuses a scheme the record lacks, so another
    record brings its own (`--views`; mantle's is the root `views.yaml`).
    A scheme with no documents yet is an empty view, with no shards.
14. **A site built without the search index offers no search.**
    `build.mjs` tells the page whether it found one; without one the
    search bar and the "Similar" links are hidden and `#/search` says why.

## Not covered

- Markdown in the list's summary column, which is still plain text.
- Math (`$…$`, in 155 bodies), shown as written.
- The views a project writes for itself (`results/views-survey.md`):
  many-valued filters, fixed predicates, compound sorts, and the Jinja
  templates that walk links (the map of a line, the dialectic). Chains and
  pattern outlines are done; a `layout: table` pattern page is not.
- Pattern syntax the SQL compiler refuses: variable-length and `CITES`
  hops, inline comparisons, label alternations.
- Graph views at scale in the browser. The three graph files are loaded
  whole and grow with the record; at ten copies the queries take 0.4–1.2 s
  under Node.
- More than one filter at a time; each filter is its own ranked copy.
- Range-request caching across visits. A warm visit made no requests within
  `max-age`; after it expires, revalidation isn't measured.
- The engine's worker memory, and a real slow device.
