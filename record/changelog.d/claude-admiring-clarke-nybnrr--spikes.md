### Documentation

- Spikes in `experiments/`, each with its method, results and costs in its
  README; nothing in them is released:
  - `duckdb-views`: every list, document and graph page of a record
    rendered on demand in the browser by DuckDB-WASM over sharded Parquet,
    with a bounded payload per page, from a views config resolved against
    the record;
  - `static-search`: search over record bodies by meaning (Blink8M, a
    static int8 model, IVF-indexed) and by keyword (BM25, indexed in Node
    by the code that queries it).
- [ADR-010](record/decisions.d/ADR-010.md) (Proposed): a view is a query and a layout, and mantle runs both,
  on demand in the browser and to write committed pages. luria's chains
  and pattern outlines compile to SQL and reproduce its pages.
