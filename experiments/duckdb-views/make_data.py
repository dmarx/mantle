# experiments/duckdb-views/make_data.py
"""Write the spike's Parquet shards and manifest from a `luria export` database.

    python make_data.py --db nuc.db --out site/data [--copies 10]

Every file is a shard of bounded size, sorted so that the one question a
page asks of it is answered by row-group statistics (min/max), not a scan.
Bounded shards keep each footer bounded too; a first read fetches it whole.
A page computes which shard to read from its route alone.

- `documents.<k>.parquet`: every document of every scheme, with frontmatter
  and body, in shard `fnv1a(code) % documentShards`, sorted by code.
- `links.<k>.parquet`: every edge twice, once from each end (`dir` out or
  in), with the other end's title, in the shard of `doc`, sorted by `doc`.
  Inbound links are computed here, by the record's reader; no source
  stores them.
- `literature.by-<sort>.<k>.parquet`: the literature rows in one sort order,
  `rank` 0-based in that order, ranks `k*shardRows` up in shard k.
- `literature.by-status-<sort>.<k>.parquet`: the same, sorted by status
  first; the manifest gives each status's first rank (`offset`).
- `manifest.json`: page size, shard sizes, the schemes (a body links their
  bare codes), and per-status counts.

Ties break by number, ascending, and nulls sort last, so a descending page
is exactly the ascending ranks read backwards.

`--copies N` writes the whole record N times over, renumbered, to see
whether a page's cost stays bounded as the record grows.
"""

from __future__ import annotations

import json
from pathlib import Path

import duckdb
import fire
import pyarrow as pa
import pyarrow.parquet as pq
from loguru import logger

SORTS = ["number", "title", "status", "published"]
LIST_COLUMNS = "number, code, title, summary, status, published"


def fnv1a(text: str) -> int:
    """32-bit FNV-1a over UTF-8: a code's document shard (the page's `fnv1a` agrees)."""
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def write(con: duckdb.DuckDBPyConnection, query: str, path: Path, row_group: int,
          stats: list[str]) -> tuple[int, int]:
    # pyarrow writes the row groups asked for; DuckDB's writer rounds a row
    # group up to its 2,048-row vector, which is what decides how much a
    # lookup reads. Statistics only for the columns a query filters by: by
    # default every column's min/max goes in the footer, and for bodies and
    # summaries that is most of their text (one documents file's footer
    # was 3.3 MB).
    pq.write_table(con.sql(query).to_arrow_table(), path, row_group_size=row_group,
                   compression="zstd", write_statistics=stats)
    return path.stat().st_size, pq.ParquetFile(path).metadata.serialized_size


def family(con: duckdb.DuckDBPyConnection, name: str, queries: list[tuple[str, Path]],
           row_group: int, stats: list[str]) -> None:
    sizes = [write(con, q, p, row_group, stats) for q, p in queries]
    logger.info(f"{name}: {len(sizes)} files, {sum(s for s, _ in sizes):,} bytes, "
                f"largest footer {max(f for _, f in sizes):,}")


def main(db: str, out: str = "site/data", copies: int = 1, page_size: int = 50,
         shard_docs: int = 500, shard_rows: int = 1000, doc_group: int = 32, link_group: int = 256) -> None:
    target = Path(out)
    target.mkdir(parents=True, exist_ok=True)
    for old in [*target.glob("*.parquet"), *target.glob("manifest.json")]:
        old.unlink()
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{Path(db).resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    if con.execute("SELECT count(*) FROM s.documents WHERE scheme = 'LIT'").fetchone()[0] == 0:
        raise SystemExit(f"{db}: no LIT documents — is this a luria export of nucleation?")

    # Copy k renames every code with a `~k` suffix and renumbers past copy
    # k-1, so codes stay unique and edges stay inside their copy.
    suffix = "CASE WHEN k = 0 THEN {c} ELSE {c} || '~' || k END"
    con.execute(f"""CREATE TEMP TABLE docs AS
        SELECT {suffix.format(c='code')} AS code, scheme, number + k * 1000000 AS number,
               title, status, date, frontmatter, body
        FROM s.documents, range({copies}) t(k)""")
    con.execute(f"""CREATE TEMP TABLE edges AS
        SELECT {suffix.format(c='source')} AS source, relation,
               {suffix.format(c='target')} AS target, because
        FROM s.edges, range({copies}) t(k)""")
    con.execute("""CREATE TEMP TABLE lit1 AS
        SELECT d.number, d.code, d.title, d.status,
               max(CASE WHEN f.field = 'summary' THEN f.value END) AS summary,
               max(CASE WHEN f.field = 'published' THEN f.value END) AS published
        FROM (SELECT * FROM s.documents WHERE scheme = 'LIT') d
        LEFT JOIN s.fields f USING (code) GROUP BY ALL""")
    con.execute(f"""CREATE TEMP TABLE lit AS
        SELECT number + k * 1000000 AS number, {suffix.format(c='code')} AS code,
               title, status, summary, published
        FROM lit1, range({copies}) t(k)""")

    codes = [c for (c,) in con.execute("SELECT code FROM docs").fetchall()]
    shards = max(1, -(-len(codes) // shard_docs))
    shard_map = pa.table({"code": codes, "shard": [fnv1a(c) % shards for c in codes]})
    con.register("shard_map", shard_map)
    family(con, "documents", [
        (f"SELECT d.* FROM docs d JOIN shard_map USING (code) WHERE shard = {k} ORDER BY code",
         target / f"documents.{k}.parquet") for k in range(shards)], doc_group, ["code"])
    con.execute("""CREATE TEMP TABLE links AS
        SELECT e.source AS doc, 'out' AS dir, e.relation, e.target AS other, o.title AS other_title
        FROM edges e LEFT JOIN docs o ON o.code = e.target
        UNION ALL
        SELECT e.target, 'in', e.relation, e.source, o.title
        FROM edges e LEFT JOIN docs o ON o.code = e.source""")
    family(con, "links", [
        (f"SELECT l.* FROM links l JOIN shard_map m ON m.code = l.doc WHERE shard = {k} "
         f"ORDER BY doc, dir DESC, relation, other", target / f"links.{k}.parquet") for k in range(shards)],
        link_group, ["doc"])

    n = con.execute("SELECT count(*) FROM lit").fetchone()[0]
    for sort in SORTS:
        for name, order in ((f"by-{sort}", f"{sort} ASC NULLS LAST, number ASC"),
                            (f"by-status-{sort}", f"status ASC, {sort} ASC NULLS LAST, number ASC")):
            con.execute(f"CREATE OR REPLACE TEMP TABLE ranked AS "
                        f"SELECT row_number() OVER (ORDER BY {order}) - 1 AS rank, {LIST_COLUMNS} FROM lit")
            family(con, f"literature.{name}", [
                (f"SELECT * FROM ranked WHERE rank // {shard_rows} = {k} ORDER BY rank",
                 target / f"literature.{name}.{k}.parquet") for k in range(-(-n // shard_rows))],
                page_size, ["rank"])
    statuses = [{"status": s, "n": c, "offset": o} for s, c, o in con.execute(
        "SELECT status, count(*), sum(count(*)) OVER (ORDER BY status) - count(*) FROM lit GROUP BY 1 ORDER BY 1"
    ).fetchall()]
    schemes = [s for (s,) in con.execute("SELECT DISTINCT scheme FROM docs ORDER BY 1").fetchall()]
    manifest = {"view": "literature", "pageSize": page_size, "shardRows": shard_rows,
                "documentShards": shards, "schemes": schemes, "statuses": statuses}
    (target / "manifest.json").write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    files = list(target.glob("*.parquet"))
    logger.info(f"{target}: {len(files)} files, {sum(p.stat().st_size for p in files):,} bytes of Parquet")


if __name__ == "__main__":
    fire.Fire(main)
