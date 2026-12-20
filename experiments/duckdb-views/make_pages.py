# experiments/duckdb-views/make_pages.py
"""Write a view's precomputed pages from the Parquet file make_data.py wrote.

    python make_pages.py --data site/data [--page_size 50]

For every filter (all works, and each status) and every sortable column,
the rows in ascending order (ties broken by number), cut into pages:

    <data>/pages/<filter>/<sort>/<n>.json   [[number, code, title, ...], ...]
    <data>/manifest.json                    page size, columns, sorts, counts

A descending page is read from the end of the ascending pages by the
browser, so it is not stored. Rows are arrays in the manifest's column
order: the key names would otherwise be repeated in every row.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import duckdb
import fire
from loguru import logger

COLUMNS = ["number", "code", "title", "summary", "status", "published"]
SORTS = ["number", "title", "status", "published"]


def slug(status: str) -> str:
    """The path segment a status's pages go under; mirrors `filterSlug`."""
    return re.sub(r"[^a-z0-9]+", "-", status.lower()).strip("-") if status else "all"


def main(data: str = "site/data", page_size: int = 50) -> None:
    root = Path(data)
    source = root / "literature.parquet"
    con = duckdb.connect()
    con.execute(f"CREATE TEMP TABLE rows AS SELECT {', '.join(COLUMNS)} FROM '{source}'")
    statuses = [s for (s,) in con.execute("SELECT DISTINCT status FROM rows ORDER BY 1").fetchall()]
    filters: dict[str, dict] = {}
    files = size = 0
    for status in ["", *statuses]:
        name = slug(status)
        if name in filters:
            raise SystemExit(f"statuses `{filters[name]['label']}` and `{status}` both file under `{name}`")
        where = "WHERE status = ?" if status else ""
        params = [status] if status else []
        count = con.execute(f"SELECT count(*) FROM rows {where}", params).fetchone()[0]
        filters[name] = {"label": status or "All statuses", "status": status, "count": count}
        for sort in SORTS:
            # NULLS LAST, so a descending page (the reverse) puts them first.
            ordered = con.execute(
                f"SELECT {', '.join(COLUMNS)} FROM rows {where} "
                f"ORDER BY {sort} ASC NULLS LAST, number ASC", params).fetchall()
            out = root / "pages" / name / sort
            out.mkdir(parents=True, exist_ok=True)
            for i in range(0, len(ordered), page_size):
                text = json.dumps([list(r) for r in ordered[i:i + page_size]],
                                  ensure_ascii=False, separators=(",", ":"))
                path = out / f"{i // page_size + 1}.json"
                path.write_text(text, encoding="utf-8")
                files += 1
                size += len(text.encode())
    manifest = {"view": "literature", "key": "number", "pageSize": page_size, "columns": COLUMNS,
                "sorts": SORTS, "filters": filters}
    (root / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf-8")
    logger.info(f"wrote {files:,} pages, {size:,} bytes, and {root / 'manifest.json'}")


if __name__ == "__main__":
    fire.Fire(main)
