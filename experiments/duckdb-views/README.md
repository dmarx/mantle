<!-- experiments/duckdb-views/README.md -->
# Spike: a record view in the browser, from precomputed pages, with DuckDB-WASM for search

**Question.** Can a view page ask for only what it shows? nucleation's
literature view is the page a visitor's browser comes closest to falling
over on. The test was whether that page's payload can be kept bounded,
which is ADR-001's R3, on GitHub Pages.

**Answer.** Yes, for every state the view declares. The spike ran in two rounds:

1. **Engine first.** Every page ran DuckDB-WASM over Parquet range reads.
   That was much better than Quartz, but not bounded: sorting and filtering
   read an index of every row, about 45 bytes per row, and every cold
   visit paid 7.9 MB for the engine.
2. **Precomputed pages (now).** The build writes every declared sort ×
   filter as fixed 50-row JSON pages. A page is a manifest plus one or two
   files, about 20 KB cold, whatever the record's size, and needs no
   engine. DuckDB loads only for a title search, the one state no file
   answers. Search is still unbounded (the index scan grows with the
   record), but no other page pays for it.

The live copy is at <https://dmarx.github.io/mantle/duckdb-views/>, deployed
from the `gh-pages` branch. `?data=data10` serves a copy ten times larger.

## What it is

- **`make_data.py`** turns a `luria export` database into two Parquet files,
  both sorted by the key:
  - `literature.parquet` holds the columns the table shows. The page no
    longer reads it; `make_pages.py` does.
  - `literature.index.parquet` holds only what a search sorts or filters
    by, plus each row's **ordinal**, its position in key order.

  `--copies N` writes the table N times over, for the scale test.
- **`make_pages.py`** writes, for each filter (all works, and each status)
  and each sortable column, the rows in ascending order cut into pages:
  `pages/<filter>/<sort>/<n>.json`, rows as arrays in the manifest's column
  order. It also writes `manifest.json`: page size, columns, sorts, and each
  filter's count.
- **`src/core/precomputed.js`** (unit-tested, no DOM) plans a page:
  - which files to fetch, and how to cut the page from them;
  - a descending page is the ascending pages read from the end, so it
    isn't stored and costs at most two fetches;
  - for a search's ordinals, which key-order pages hold those rows.
- **`src/core/view.js`** (unit-tested) declares the view, parses the hash
  state, refusing anything undeclared, and writes the one SQL query: a
  search's ordinals and match count, in one scan of the index.
- **`src/main.js`** is the page. It renders from the manifest and the pages,
  declares `data-render-state` on `<main>`, and writes every failure into
  the page, clearing the rows of the state before.
- **`src/search.js`** is the engine. The page `import()`s it only for a
  search, and esbuild splits it into its own chunk, so first paint never
  downloads it. It runs behind a capability probe (ADR-008) and fetches
  the Parquet extension from the site, not `extensions.duckdb.org`. The
  extension's files are pinned by sha256 in `build.mjs`, fetched at build,
  and never committed.
- **`serve.mjs`** is a local server that behaves the way Pages does where it
  matters here: 206 ranges, `max-age=600` with an ETag, and gzip. It can
  tally bytes per path.
- **`measure.mjs`** runs each target on one emulated network: 40 ms latency,
  20 Mbit/s down. It takes the median of 3 cold visits, each in a fresh
  profile, then a warm visit in the same profile.

```
python make_data.py --db nuc.db                       # data/
python make_data.py --db nuc.db --out site/data10 --copies 10
python make_pages.py --data site/data && python make_pages.py --data site/data10
npm install && npm test && npm run build
node measure.mjs 3                                    # local server, and the live Quartz page
SKIP_QUARTZ=1 LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs 3
```

## Results, round 2: precomputed pages (2026-12-20, median of 3, on Pages)

From `results/measure-precomputed-live.json`; the local run is
`measure-precomputed-local.json` and agrees. The Quartz row is round 1's.

| Page | Cold, to rows | Warm | Cold transfer | Warm transfer | Page heap | DOM nodes |
|---|---|---|---|---|---|---|
| Quartz, `docs/literature/readme` | 36.0 s | 28.6 s | 37.62 MB | 0 | 254 MB | 83,859 |
| Precomputed, 1×, number order | 0.41 s | 0.10 s | 28.3 KB | 0 | 2.8 MB | 392 |
| Precomputed, 10×, title order | 0.41 s | 0.09 s | 10.4 KB, see below | 0 | 2.8 MB | 392 |
| Precomputed, 10×, title descending, last page | 0.41 s | 0.06 s | 10.4 KB | 0 | 2.8 MB | 112 |
| Search, 10×, title contains "gauge" (engine on demand) | 8.4 s | 1.8 s | 10.52 MB | 0 | 6.2 MB | 251 |

- **Transfer on Pages includes response headers**, about 3.7 KB a visit;
  the local server counts bodies only (24.6 KB and 6.7 KB).
- **A precomputed page costs the same at 1× and 10×.** A cold visit fetches
  the HTML, `app.js` (2.3 KB gzipped), a shared 0.9 KB chunk, the manifest
  (0.3 KB) and one page file. Re-sorting fetches one more page file:
  0.14 s.
- **Read the 10× title row's bytes with care.** Its copies sort next to each
  other in title order, so a page holds ten near-identical rows and
  compresses to 2.5 KB. Its last page descending is the same file as its
  first page ascending, reversed. The honest cost of a page is a 1× page's: 38 KB raw,
  about 15–17 KB gzipped. That doesn't change with the record's size.
- **Search, at 10×** (`serve.mjs` tally by path):
  - 7.11 MB `duckdb-eh.wasm`;
  - 2.04 MB the whole index, read once;
  - 0.70 MB the Parquet extension, now from the site;
  - 0.19 MB the worker, and 0.05 MB the engine chunk;
  - 0.47 MB the 30 hit rows, from 30 key-order page files.

  The first version of search fetched rows from `literature.parquet` with
  per-key lookups and counted in a separate scan. That cost 17.17 MB and
  14.4 s locally: 7.2 MB of row groups and read-ahead, and the index read twice.
- **Build output** is 716 page files (26.2 MB raw) at 1× and 6,976 files
  (263.6 MB) at 10×. It grows with rows × sorts × 2, because every row is
  in "all" and in its own status. That's storage, which R2 bounds, not page
  weight.

## Results, round 1: engine first (median of 3, `results/measure-live.json`)

nucleation at #1125's head (`b2d8b8e0c`), exported by luria 2.2.0: 4,351
works. This was the page at commit b3396a4.

| Page | Cold, to rows | Warm | Cold transfer | Warm transfer | Page heap | DOM nodes |
|---|---|---|---|---|---|---|
| Quartz, `docs/literature/readme` | 36.0 s | 28.6 s | 37.62 MB | 0 | 254 MB | 83,859 |
| Spike, 1×, number order | 6.4 s | 1.3 s | 8.52 MB | 0 | 4.9 MB | 388 |
| Spike, 10×, title order | 16.9 s | 2.8 s | 18.01 MB | 0 | 4.6 MB | 388 |
| Spike, 10×, last page | 6.9 s | 1.3 s | 10.27 MB | 0 | 4.3 MB | 108 |

- **Quartz**:
  - 34.74 MB of its transfer is `contentIndex.json`, which every Quartz page
    fetches and parses: 107 MB uncompressed, holding the full text of 15,465
    pages.
  - The page itself is 9.1 MB of HTML, with 4,366 table rows and 25,983
    links.
  - Even warm, with nothing transferred, it takes 28.6 s, which is parsing.
  - An earlier run in throwaway browser contexts measured its heap at about
    1 GB, so treat 254 MB as a lower bound.
- **Spike**:
  - 7.25 MB of every cold visit is the engine, and 0.66 MB is DuckDB's
    Parquet extension, which it fetches from `extensions.duckdb.org`, a third
    party.
  - At 1×, the data costs about 0.6 MB.
  - Re-sorting takes about 1.1 s. One `IN (…)` lookup took 80 ms but read the
    whole file, so 50 separate lookups trade time for bytes.
  - The page heap excludes the engine's worker, whose memory isn't measured
    here.
- **Local and Pages agree** within a few percent on every row (compare
  `results/measure-local.json`). A local run with the engine uncompressed
  cost 37.14 MB and 18.4 s cold, which is why the next point matters.

## What round 1 learned

1. **Pages gzips `.wasm`**, so the engine costs 7.25 MB, not 35.7 MB.
2. **Pages also gzips `.parquet`, and that does no harm.** A range request
   that asks for gzip, as curl can, gets a range of the gzipped bytes. But a
   browser asks for no compression on range requests, so it gets the real
   bytes and the real length (`content-range: …/1132152`).
3. **`ORDER BY … LIMIT 50` reads every column of every row.** At 10× that
   meant 33 MB for one page. Finding the keys first, from a narrow index,
   fixed that.
4. **Range-bounded fetch by key doesn't help a page sorted by another
   column.** That page's keys span the whole file. DuckDB prunes row groups
   by min/max statistics, not by the values of an `IN` list.
5. **One `= key` lookup per row prunes, but each lookup still reads a whole
   row group, plus read-ahead.** Smaller row groups made it worse, because
   overhead grew faster than the savings:
   - at 256 rows, a title-sorted page cost about 10 MB;
   - at 32 rows, about 9 MB, slower, and with a 20 MB file.
6. **DuckDB's writer won't make row groups under 2,048 rows**, its vector
   size. `make_data.py` writes with pyarrow, which honours the size asked
   for.
7. **The index sets a floor.** Statuses, the total and the title sort all
   scan it, and read-ahead pulls in most of it: 1.05 MB at 10×, about 45
   bytes per row. That is the term that grows with the record.
8. **Warm visits cost nothing.** In a browser with a disk cache, a second
   visit within the ten-minute max-age makes no request at all. Playwright's
   throwaway contexts keep the cache in memory and refetch the engine, which
   made warm visits look like 7 MB until a persistent profile was used.

## What round 2 learned

1. **A page needs no engine when the build has already answered it.**
   Every state a view declares (sort, direction, filter, page) is a file,
   or two for a descending page.
2. **Storing only ascending pages is enough.** A descending page is the
   same rows reversed, cut from the end. That holds only if "descending"
   means exactly "ascending reversed", nulls and ties included, so the
   engine's query orders that way too (`DESC NULLS FIRST, key DESC`).
3. **The engine should find rows, not fetch them.** Once the index carries
   each row's ordinal, a search's rows come from the key-order pages the
   site already serves. The engine reads only the index.
4. **A window count gives a page and its total in one scan**
   (`count(*) OVER ()` is evaluated before `LIMIT`).
5. **DuckDB-WASM 1.29.0 asks for its extension at
   `<repository>/v1.1.1/wasm_eh/parquet.duckdb_extension.wasm`.**
   `SET custom_extension_repository` points it at the site.
6. **The engine is the wrong tool for a title search.** 8 of search's
   10.5 MB is the engine. A precomputed list of titles and ordinals,
   scanned in plain JavaScript, would cost about the index's 2 MB and no
   startup. The engine earns its weight only for ad-hoc queries: a
   combination of filters, a range, a query console.

## Still open

- **Search is not bounded.** It reads the whole index, about 47 bytes per
  row, plus the engine. A search past its last page reports "past the last
  page, 1", because an empty page carries no count.
- Document pages: a body, its fields and its edges.
- Rendering markdown in summaries (shown as plain text here).
- The engine's worker memory.
- A real slow device.
