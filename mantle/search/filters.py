# mantle/search/filters.py
"""What search results can be filtered by (ADR-032): for each field views.yaml's
`search.filters` names, its values, and which documents hold each.

`filters/<k>.json` is the k-th filter's: for each document, in the index's
order, the positions of its values in the manifest's list. The page fetches one
only when a reader filters by it. A document's kind has none: `codes.json`,
which every search has, says it. The manifest's `filters` is what the menus
need: `[{field, label, values: [{value, label, n}]}]`, a value held by none left
out. Values come in the order the record declares them, then any others by name.

A value reads as the record's label for it, unless two schemes call it
different things (`Active` is "Worth reading" on one and "In force" on
another): then as itself. A field's declared default stands for a document that
doesn't write it, as it does in a list.
"""
from __future__ import annotations

import json
from pathlib import Path

import duckdb


def _held(db: Path, field: str) -> dict[str, list[str]]:
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{db.resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    held: dict[str, list[str]] = {}
    for code, value in con.execute("SELECT code, value FROM s.fields WHERE field = ? AND value IS NOT NULL ORDER BY code, position", [field]).fetchall():
        held.setdefault(code, []).append(str(value))
    return held


def _agreed(said: list[str], otherwise: str) -> str:
    """What every scheme calls it, or `otherwise` when they differ or say nothing."""
    return said[0] if said and len(set(said)) == 1 else otherwise


def filter_of(field: str, docs: list[tuple[str, str]], held: dict[str, list[str]], schemes: dict) -> tuple[dict, list[list[int]]]:
    """A filter as the manifest lists it, and each document's values by position. `docs` is (code, scheme) in index order."""
    if field == "scheme":
        declared = {name: [spec.get("title") or name] for name, spec in schemes.items()}
        label, of = "Kind", {code: [scheme] for code, scheme in docs}
    else:
        specs = {name: s for name, spec in schemes.items() if (s := spec["fields"].get(field) or spec["plain"].get(field))}
        declared = {}
        for spec in specs.values():
            for v in spec.get("values") or []:
                declared.setdefault(v["value"], []).append(v.get("label") or v["value"])
        label = _agreed([s["label"] for s in specs.values() if s.get("label")], field.replace("_", " ").capitalize())
        def default(scheme: str) -> list[str]:
            given = specs.get(scheme, {}).get("default")
            return [] if given in (None, "", []) else [str(v) for v in (given if isinstance(given, list) else [given])]
        of = {code: held.get(code) or default(scheme) for code, scheme in docs}
    counts: dict[str, int] = {}
    for values in of.values():
        for v in dict.fromkeys(values):
            counts[v] = counts.get(v, 0) + 1
    order = [v for v in declared if v in counts] + sorted(v for v in counts if v not in declared)
    at = {v: i for i, v in enumerate(order)}
    return ({"field": field, "label": label, "values": [{"value": v, "label": _agreed(declared.get(v, []), v), "n": counts[v]} for v in order]},
            [[at[v] for v in dict.fromkeys(of[code])] for code, _ in docs])


def write_filters(target: Path, db: Path, docs: list[tuple[str, str]], fields: list[str], meta: dict) -> list[dict]:
    """Write each filter's file; returns the manifest's `filters`."""
    out = []
    (target / "filters").mkdir(exist_ok=True)
    for k, field in enumerate(fields):
        entry, held = filter_of(field, docs, {} if field == "scheme" else _held(db, field), meta["schemes"])
        if field != "scheme":
            (target / "filters" / f"{k}.json").write_text(json.dumps(held, separators=(",", ":")))
        out.append(entry)
    return out
