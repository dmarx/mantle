# mantle/terms.py
"""Term indexes: views.yaml's `terms`, a page per value of a many-valued vocabulary field, listing every
document that carries it, whatever its scheme (ADR-019).

    terms: [tags, line, works]

A list view is one scheme's documents, and a many-valued field can't
filter one: a document would sit in several groups (views.py). A term
index is the other way round: it starts from the field. Each named field
must be a many-valued vocabulary field of some scheme; anything else is
refused by name (DP-001). The schemes that declare it may do so with
different vocabularies (a record's decisions often have their own tags).
The index merges them in the record's scheme order: its title and blurb
name each vocabulary, and a value two of them declare keeps its first
meaning. Every document that carries the field is indexed, including
those of a scheme that doesn't declare it, and a value no vocabulary
declares follows the declared ones, labelled by itself.

Written as one ranked copy, `terms.<field>.<k>.parquet`: a row per
(document, value), ranked by the value's declared order, then the
record's scheme order, then number, `k*shardRows` ranks to a shard. The
manifest gives each value its count and first rank, so a term's page is a
rank range, as a filtered list page is. A declared value no document
carries is listed with none, so the index shows what the vocabulary
offers as well as what is used.

A vocabulary sourced from a scheme (LU-ADR-156) has a document per
term: the term keeps its `code`, so its page and the document's link to
each other.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import duckdb
import pyarrow as pa

from mantle.views import literal

LAST = 1 << 30  # ranks an undeclared value or scheme after every declared one


@dataclass(frozen=True)
class TermIndex:
    field: str
    title: str
    blurb: str
    values: list[dict]  # declared {value, label, blurb}, merged in order


def resolve_terms(config: dict, meta: dict) -> list[TermIndex]:
    names = config.get("terms") or []
    if not isinstance(names, list):
        raise ValueError(f"views.yaml `terms` is a list of field names, not {names!r}")
    out = []
    for name in names:
        declared = [s["fields"][name] for s in meta["schemes"].values() if name in s["fields"]]
        if not declared:
            raise ValueError(f"term index `{name}`: `{name}` is not a vocabulary field of any scheme")
        if not any(d["many"] for d in declared):
            raise ValueError(f"term index `{name}`: `{name}` takes one value; a list view's filter "
                             f"already pages through its values")
        vocabularies = {}
        for d in declared:
            vocabularies.setdefault(d.get("vocabulary") or d["label"], d)
        values = {}
        for d in vocabularies.values():
            for v in d["values"]:
                values.setdefault(v["value"], v)
        out.append(TermIndex(name, " / ".join(d["label"] for d in vocabularies.values()),
                             " ".join(d.get("blurb", "") for d in vocabularies.values() if d.get("blurb")),
                             list(values.values())))
    return out


def write_terms(con: duckdb.DuckDBPyConnection, index: TermIndex, schemes: list[str], target: Path,
                page_size: int, shard_rows: int) -> dict:
    """An index's ranked copy, from make_data's `docs` and `vals` tables, and its manifest entry."""
    from mantle.make_data import family  # make_data imports this module

    declared = [v["value"] for v in index.values]
    con.register("term_order", pa.table({"value": pa.array(declared, pa.string()),
                                         "i": pa.array(range(len(declared)), pa.int64())}))
    con.register("scheme_order", pa.table({"scheme": pa.array(schemes, pa.string()),
                                           "j": pa.array(range(len(schemes)), pa.int64())}))
    con.execute(f"""CREATE OR REPLACE TEMP TABLE tranked AS
        SELECT row_number() OVER (ORDER BY coalesce(o.i, {LAST}), t.value, coalesce(so.j, {LAST}), t.scheme, t.number)
                 - 1 AS rank, t.*
        FROM (SELECT DISTINCT v.value, d.scheme, d.number, d.code, d.title, d.status, s.summary
              FROM vals v JOIN docs d USING (code)
              LEFT JOIN (SELECT code, max(value) AS summary FROM vals
                         WHERE field = 'summary' AND position = 0 GROUP BY code) s USING (code)
              WHERE v.field = {literal(index.field)}) t
        LEFT JOIN term_order o USING (value) LEFT JOIN scheme_order so USING (scheme)""")
    [(rows, n)] = con.execute("SELECT count(*), count(DISTINCT code) FROM tranked").fetchall()
    family(con, f"terms.{index.field}", [
        (f"SELECT * FROM tranked WHERE rank // {shard_rows} = {k} ORDER BY rank",
         target / f"terms.{index.field}.{k}.parquet") for k in range(-(-rows // shard_rows))],
        page_size, ["rank"])
    used = {v: (c, o) for v, c, o in con.execute(
        "SELECT value, count(*), min(rank) FROM tranked GROUP BY value ORDER BY min(rank)").fetchall()}
    meaning = {v["value"]: v for v in index.values}
    values = [{"value": v, "label": meaning.get(v, {}).get("label") or v, "blurb": meaning.get(v, {}).get("blurb", ""),
               "n": used.get(v, (0, None))[0], "offset": used.get(v, (0, None))[1],
               **({"code": meaning[v]["code"]} if meaning.get(v, {}).get("code") else {})}
              for v in [*declared, *(u for u in used if u not in meaning)]]
    con.execute("DROP TABLE tranked")
    con.unregister("term_order")
    con.unregister("scheme_order")
    return {"field": index.field, "title": index.title, "blurb": index.blurb, "n": n, "rows": rows,
            "values": values}
