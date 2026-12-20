<!-- experiments/duckdb-views/README.md -->
# Spike: any record page, rendered in the browser by DuckDB-WASM over sharded Parquet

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
- The build writes 98 Parquet files, 54 MB, for nucleation's documents,
  links and literature view. Storage grows with the record, linearly, but
  no longer with the number of pages × sorts × filters.

The live copy is at <https://dmarx.github.io/mantle/duckdb-views/>, deployed
from the `gh-pages` branch. `?data=data10` serves a copy ten times larger,
but only the shards the measured routes read (see `data10/README.txt`).

Routes:
- `#/literature?sort=title&dir=desc&page=2&status=Active`
- `#/doc/LIT-001`, for any document of any scheme
- `#/search?q=…`, with `engine=bm25`, `scheme=`, `boost=1`,
  `near=CODE&hops=1|2`, `like=CODE` and `page=`: search (below)

## Semantic search

Every page has a search bar, and `#/search` searches the record's bodies.
The bar chooses the engine: **Blink8M**, by meaning (the blink-8M static
model; the default), or **BM25**, by keyword. The search is
static-search's (`../static-search`, whose README has the method, the
quality and the costs); this site bundles its `web/src/search.js` and
serves its indexes from `site/search/`.
- A BM25 search fetches about 177 KB the first time, and never the Blink8M
  index. "Similar" and "Lift by links" are Blink8M's.
- The Blink8M index (22 MB) downloads once per visit, the first time the
  bar is focused with Blink8M chosen, or a Blink8M search page opens. Its progress shows inside the search
  box, so the page below never moves.
- A search that takes more than a quarter second shows a spinner in the
  box too. Paging is faster than that, so it shows nothing.
- "Literature" in the nav is a browse list of the LIT scheme only, with
  sorting and a status filter. It is not a text search; BM25 is.
- A visit that only searches never starts DuckDB. The engine starts the
  first time a list or document page is shown.
- Results page through every document, ten at a time. They can be limited
  to a kind, or to documents within one or two links of a document, and
  lifted by their links' scores.
- A document page links to "Similar documents" and "Similar among its
  links". Its search bar can search within two links of it.
- Results open document pages here, so the index stays loaded while you
  browse.

The round-3 numbers below were measured before search joined the site.
List and document pages run the same queries, but the engine now starts on
the first such page rather than at load. That hasn't been re-measured.

## How a page stays bounded

Every query is answered by Parquet row-group statistics (min/max), from a
file of bounded size, chosen from the route alone:

- **A document page is `code = ?`** in `documents.<k>.parquet`, where `k` is
  `fnv1a(code) % shards`, plus `doc = ?` in `links.<k>.parquet`.
  - The links file holds every edge twice, once from each end, with the
    other end's title. So "Linked from" is computed by the reader, and no
    source stores it.
  - A shard is about 500 documents, in row groups of 32.
- **A list page is `rank BETWEEN a AND b`** in a copy of the rows sorted
  that way, cut into shards of 1,000 ranks; a page reads one or two
  shards.
  - A status filter reads a second copy, sorted by status first, starting
    from that status's first rank (`offset` in `manifest.json`).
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

- **`make_data.py`** turns a `luria export` database into the shards and
  `manifest.json` (page size, shard sizes, per-status counts). `--copies N`
  writes the whole record N times over, for the scale test.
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

```
python make_data.py --db nuc.db                       # data/
python make_data.py --db nuc.db --out site/data10 --copies 10
python -m pytest tests && npm install && npm test
npm run build                                         # also copies ../static-search/web/data to site/search/
SKIP_QUARTZ=1 node measure.mjs 3
SKIP_QUARTZ=1 LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs 3
```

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

## Not covered

- Markdown in the list's summary column, which is still plain text.
- Math (`$…$`, in 155 bodies), shown as written.
- Pages for the other views (combined tables, other schemes' indexes).
  Each is the same shape as the literature view.
- Search. A title search over the sorted copies would scan one column of
  every shard, so it's unbounded.
- Range-request caching across visits. A warm visit made no requests within
  `max-age`; after it expires, revalidation isn't measured.
- The engine's worker memory, and a real slow device.
