# mantle/record_meta.py
"""What a record's configuration says its schemes are, as JSON: the part of a
view that the record's documents don't carry.

    python -m mantle.record_meta --root PATH/TO/record --out build/record-meta.json

A stand-in. `luria export` writes documents, fields and edges, but not
what a scheme is called, what it is for, or what its vocabularies' values
mean, and a list view needs all three: its title, its blurb, and the
labels and meanings of its filters (the legend luria's own index prints).
This reads them with luria's own loader, not a second reading of
luria.yaml, and writes what the export would need to carry for mantle to
need nothing else (ADR-001). Each scheme gets:
- `title`, `blurb` (the prefix when undeclared);
- `fields`: each vocabulary field, with `label`, `many`, `default`, and
  `values` in declared order, each {value, label, blurb}, and for `status`
  a `tone`: `active` (the scheme's in-force word), `pending` (luria's
  undecided set) or `other`, so the page can colour by meaning, not by word;
- `plain`: each plain field, with `label`, `type`, `many`, `blurb`,
  `default`.
Beside the schemes, `site` carries the record's own title (luria's
`site.title`, the repository's name when undeclared).
A `default` is the value a document has when it doesn't write the field
(LEAD's `priority` is 50 unset). The export holds only what is written, so
without it a view would rank unset values last, not where luria puts them.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from luria import adr_pending, config


def _values(vocab, tone=None) -> list[dict]:
    values = [{"value": k, "label": (m or {}).get("label") or k, "blurb": (m or {}).get("blurb", "")}
              for k, m in (vocab.values_by_name or {}).items()]
    return [{**v, "tone": tone(v["value"])} for v in values] if tone else values


def _tone(scheme):
    """What a status value means, as luria decides it: in force is the scheme's
    `active` word, pending is luria's undecided set for the scheme, and
    everything else is neither. The page colours by tone, never by word."""
    pending = adr_pending.undecided(scheme)
    return lambda value: "active" if value == scheme.active else "pending" if value in pending else "other"


def _default(value) -> str | list[str] | None:
    """A default as the export writes values: text, or a list of text for a many-valued field."""
    if value is None:
        return None
    return [str(v) for v in value] if isinstance(value, (list, tuple)) else str(value)


def describe(root: Path) -> dict:
    with config.rooted(Path(root).resolve()):  # undecided() reads the current project's `pending:`
        return _describe(config.current())


def _describe(cfg) -> dict:
    schemes = {}
    for prefix, s in cfg.schemes.items():
        schemes[prefix] = {
            "title": s.title or prefix,
            "blurb": " ".join((s.blurb or "").split()),
            "fields": {v.field: {"label": v.label or v.field, "many": bool(v.many), "default": _default(v.default),
                                 "values": _values(v, _tone(s) if v.field == "status" else None)}
                       for v in s.vocabularies or ()},
            "plain": {f.field: {"label": f.label or f.field, "type": f.type or "", "many": bool(f.many),
                                "blurb": f.blurb or "", "default": _default(f.default)} for f in s.plain_fields or ()},
        }
        schemes[prefix]["references"] = {
            r.field: {"label": " ".join((r.label or "").split()), "schemes": list(r.scheme or ()),
                      "converse": r.converse or ""}
            for r in s.references or ()}
    return {"site": {"title": cfg.site.title}, "schemes": schemes, "chains": _chains(cfg), "patterns": _patterns(cfg)}


def _chains(cfg) -> dict:
    """Each declared chain as the config states it: what a graph view walks and where luria writes it."""
    return {name: {"scheme": c.scheme, "relation": list(c.relation), "sibling": c.sibling or "",
                   "invariant": c.invariant or "", "facet_by": list(c.facet_by), "title": c.title or name,
                   "blurb": " ".join((c.blurb or "").split()), "output": cfg.rel(c.output)}
            for name, c in cfg.chains.items()}


def _node(n) -> dict:
    # luria 2.2 calls a node's inline comparisons `test`; 3.0 `where`.
    if getattr(n, "where", None) or getattr(n, "test", None):
        raise ValueError(f"`({n.var}:{n.label} WHERE ...)`: inline comparisons are not carried yet")
    return {"var": n.var, "label": n.label, "props": [list(p) for p in n.props], "bound": n.bound}


def _path(p) -> dict:
    return {"nodes": [_node(n) for n in p.nodes],
            "hops": [{"fields": list(h.fields), "right": h.right, "low": h.low, "high": h.high} for h in p.hops]}


def _patterns(cfg) -> dict:
    """Each declared pattern, parsed by luria's own parser, as its parse tree: nodes, hops and `WHERE NOT`
    paths. A pattern outside what this carries is listed with `refused` and the reason, not dropped."""
    out = {}
    for name, p in cfg.patterns.items():
        entry = {"match": " ".join(p.match.split()), "output": cfg.rel(p.output) if p.output else "",
                 "title": p.title or "", "blurb": " ".join((p.blurb or "").split()), "layout": p.layout,
                 "facet_by": list(p.facet_by), "report": bool(p.report)}
        try:
            if p.parsed.variants:
                raise ValueError("a label alternation is not carried yet")
            entry["path"] = _path(p.parsed.path)
            entry["negations"] = [_path(n) for n in p.parsed.negations]
        except ValueError as exc:
            entry["refused"] = str(exc)
        out[name] = entry
    return out


def main(root: str, out: str = "record-meta.json") -> None:
    Path(out).write_text(json.dumps(describe(Path(root)), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    fire.Fire(main)
