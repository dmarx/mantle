# experiments/duckdb-views/make_data.py
"""Write the literature view's Parquet file from a `luria export` database.

    python make_data.py --db nuc.db --out site/data --row_group 256 [--copies 10]

Two files, both sorted by number so row-group statistics bound a read by key:

- `literature.parquet`: one row per LIT document, the columns nucleation's
  literature table shows. Bodies are left out; a view page never shows one.
- `literature.index.parquet`: only the columns a search sorts or filters
  by, and each row's ordinal (its position in number order), so a search
  never reads a summary: the ordinal names the precomputed page holding
  the row (make_pages.py writes them).

`--copies N` writes the table N times over, renumbered, to see whether a
page's payload stays bounded as the record grows.
"""

from __future__ import annotations

from pathlib import Path

import duckdb
import fire
import pyarrow.parquet as pq
from loguru import logger

QUERY = """
SELECT d.number, d.code, d.title, d.status,
       max(CASE WHEN f.field = 'summary' THEN f.value END) AS summary,
       max(CASE WHEN f.field = 'published' THEN f.value END) AS published
FROM s.documents d LEFT JOIN s.fields f USING (code)
WHERE d.scheme = 'LIT'
GROUP BY ALL
ORDER BY d.number
"""


INDEX = "SELECT number, row_number() OVER (ORDER BY number) - 1 AS ordinal, title, status, published FROM rows ORDER BY number"


def main(db: str, out: str = "site/data", row_group: int = 256, copies: int = 1) -> None:
    target = Path(out)
    target.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{Path(db).resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    con.execute(f"CREATE TEMP TABLE one AS {QUERY}")
    if con.execute("SELECT count(*) FROM one").fetchone()[0] == 0:
        raise SystemExit(f"{db}: no LIT documents — is this a luria export of nucleation?")
    # Copy k is renumbered past the last number of copy k-1, and its codes
    # suffixed, so keys stay unique and the sort order stays the key order.
    con.execute(f"""CREATE TEMP TABLE rows AS
        SELECT number + k * 1000000 AS number,
               CASE WHEN k = 0 THEN code ELSE code || '~' || k END AS code,
               title, status, summary, published
        FROM one, range({copies}) t(k) ORDER BY 1""")
    # pyarrow writes the row groups asked for; DuckDB's writer rounds a
    # row group up to its 2,048-row vector, which is what decides how much
    # a fetch by key reads.
    for name, query in (("literature.parquet", "SELECT * FROM rows"),
                        ("literature.index.parquet", INDEX)):
        path = target / name
        pq.write_table(con.execute(query).to_arrow_table(), path,
                       row_group_size=row_group, compression="zstd")
        meta = pq.ParquetFile(path).metadata
        logger.info(f"wrote {path}: {meta.num_rows} rows, {path.stat().st_size:,} bytes, "
                    f"{meta.num_row_groups} row groups of up to {row_group}")


if __name__ == "__main__":
    fire.Fire(main)
