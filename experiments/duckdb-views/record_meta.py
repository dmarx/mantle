# experiments/duckdb-views/record_meta.py
"""What a record's configuration says its schemes are, as JSON: the part of a
view that the record's documents don't carry.

    python record_meta.py --root PATH/TO/record --out record-meta.json

A stand-in. `luria export` writes documents, fields and edges, but not
what a scheme is called, what it is for, or what its vocabularies' values
mean, and a list view needs all three: its title, its blurb, and the
labels and meanings of its filters (the legend luria's own index prints).
This reads them with luria's own loader, not a second reading of
luria.yaml, and writes what the export would need to carry for mantle to
need nothing else (ADR-001). Each scheme gets:
- `title`, `blurb` (the prefix when undeclared);
- `fields`: each vocabulary field, with `label`, `many`, `default`, and
  `values` in declared order, each {value, label, blurb};
- `plain`: each plain field, with `label`, `type`, `many`, `blurb`,
  `default`.
A `default` is the value a document has when it doesn't write the field
(LEAD's `priority` is 50 unset). The export holds only what is written, so
without it a view would rank unset values last, not where luria puts them.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from luria import config


def _values(vocab) -> list[dict]:
    return [{"value": k, "label": (m or {}).get("label") or k, "blurb": (m or {}).get("blurb", "")}
            for k, m in (vocab.values_by_name or {}).items()]


def _default(value) -> str | list[str] | None:
    """A default as the export writes values: text, or a list of text for a many-valued field."""
    if value is None:
        return None
    return [str(v) for v in value] if isinstance(value, (list, tuple)) else str(value)


def describe(root: Path) -> dict:
    cfg = config.load(Path(root))
    schemes = {}
    for prefix, s in cfg.schemes.items():
        schemes[prefix] = {
            "title": s.title or prefix,
            "blurb": " ".join((s.blurb or "").split()),
            "fields": {v.field: {"label": v.label or v.field, "many": bool(v.many), "default": _default(v.default),
                                 "values": _values(v)}
                       for v in s.vocabularies or ()},
            "plain": {f.field: {"label": f.label or f.field, "type": f.type or "", "many": bool(f.many),
                                "blurb": f.blurb or "", "default": _default(f.default)} for f in s.plain_fields or ()},
        }
    return {"schemes": schemes}


def main(root: str, out: str = "record-meta.json") -> None:
    Path(out).write_text(json.dumps(describe(Path(root)), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    fire.Fire(main)
