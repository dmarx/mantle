<!-- experiments/duckdb-views/README.md -->
# Spike: a record view queried in the browser by DuckDB-WASM over Parquet

**Question.** Can a view page ask for only what it shows? nucleation's
literature view is the page a visitor's browser comes closest to falling
over on. The test was whether DuckDB-WASM, reading Parquet over HTTP range
requests from GitHub Pages, keeps that page's payload bounded, which is
ADR-001's R3.

**Answer.** It's much better than Quartz, but it isn't bounded. A page still
grows with the view's row count, at about 45 bytes per row, because sorting
and filtering read an index of every row. The cost of the engine (7.9 MB
cold, nothing warm) is paid once.

The live copy is at <https://dmarx.github.io/mantle/duckdb-views/>, deployed
from the `gh-pages` branch. `?data=data10` serves a copy ten times larger.

## What it is

- **`make_data.py`** turns a `luria export` database into two Parquet files,
  both sorted by the key:
  - `literature.parquet` holds the columns the table shows;
  - `literature.index.parquet` holds only the columns a page sorts or filters
    by.

  `--copies N` writes the table N times over, for the scale test.
- **`src/core/view.js`** (unit-tested, no DOM) turns the hash state into SQL.
  A page is fetched in two phases:
  1. Find the 50 keys in the index.
  2. Fetch each row with its own `= key` lookup.
- **`src/main.js`** is the page:
  - It starts the engine behind a capability probe.
  - It declares `data-render-state` on `<main>`.
  - It writes every failure into the page.
- **`serve.mjs`** is a local server that behaves the way Pages does where it
  matters here: 206 ranges, `max-age=600` with an ETag, and gzip.
- **`measure.mjs`** runs both the spike and the live Quartz page on one
  emulated network: 40 ms latency, 20 Mbit/s down. It takes the median of 3
  cold visits, each in a fresh profile, then a warm visit in the same
  profile.

```
python make_data.py --db nuc.db                       # data/
python make_data.py --db nuc.db --out site/data10 --copies 10
npm install && npm test && npm run build
node measure.mjs 3                                    # local server, and the live Quartz page
LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs 3
```

## Results (2026-12-20, median of 3, `results/measure-live.json`)

nucleation at #1125's head (`b2d8b8e0c`), exported by luria 2.2.0: 4,351
works.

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

## What was learned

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

## What would bound it

These findings suggest precomputing pages at build time, so they're
fixed-size, and making the engine optional:

- **For each sort and filter a view declares, the build writes the pages.**
  For example, `literature/by-title/asc/0042.json` holds 50 complete rows,
  plus a small manifest of the counts.
  - A page then costs one fetch of about 30 KB, whatever the record's size.
  - Rendering it needs no engine, so first paint has no 7.9 MB step.
  - Storage grows with rows × sort orders × filter values. That's build
    output, not page weight. R2 bounds the total.
- **DuckDB loads only when a visitor asks for something no precomputed page
  answers**, such as an ad-hoc filter, a combination of filters, or a query
  console. It sits behind the probe ADR-008 already requires, and reading a
  page never depends on it.
- **If DuckDB stays, host its Parquet extension with the site** (DuckDB-WASM's
  `custom_extension_repository`), so a page doesn't depend on
  `extensions.duckdb.org`.

## Not covered

- Document pages: a body, its fields and its edges.
- Search.
- Rendering markdown in summaries (shown as plain text here).
- The engine's worker memory.
- A real slow device.
