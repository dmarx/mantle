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
- `fields`: each vocabulary field, with `label`, `vocabulary` (its name),
  `blurb`, `many`, `closed`, `default`, and `values` in declared order, each
  {value, label, blurb}, plus `code`, the document defining it, when the
  vocabulary is sourced from a scheme (LU-ADR-156), and `groups`, the
  record's groups the value is in, where the field declares any (views.yaml's
  `fields` can colour a group, ADR-016);
- `plain`: each plain field, with `label`, `type`, `many`, `blurb`,
  `default`.
Beside the schemes, `site` carries the record's own title (luria's
`site.title`, the repository's name when undeclared), and `generated` what
luria writes, as luria's own view templates read it: each scheme's `dir`,
`output` and `render`, each journal's, chain's and view's `output`, and the
fixed paths. `journals` describes each journal as a `journal-book` binding
needs it: `title`, `blurb`, `granularity`, `dir` and `output`. A composition's `generated` query lists these (MA-ADR-025);
they are luria's for as long as luria writes them.
A `default` is the value a document has when it doesn't write the field
(LEAD's `priority` is 50 unset). The export holds only what is written, so
without it a view would rank unset values last, not where luria puts them.
"""

from __future__ import annotations

import json
from pathlib import Path

import fire
from luria import config


def _values(vocab, groups: dict[str, list[str]] | None = None) -> list[dict]:
    # A sourced vocabulary's term carries the document that defines it (LU-ADR-156).
    values = [{"value": k, "label": (m or {}).get("label") or k, "blurb": (m or {}).get("blurb", ""),
               **({"code": m["code"]} if (m or {}).get("code") else {})}
              for k, m in (vocab.values_by_name or {}).items()]
    if not groups:
        return values
    return [{**v, "groups": [g for g, words in groups.items() if v["value"] in words]} for v in values]


def _groups(scheme, field: str) -> dict[str, list[str]]:
    """The groups the record declares on a field, in declared order: a fact
    about the record, not a meaning. luria gives no group name a meaning
    (LU-ADR-167), and neither does mantle: a pill rule in views.yaml may match one."""
    return {g.name: sorted(g.tags) for g in scheme.tag_groups or () if g.field == field}


def _default(value) -> str | list[str] | None:
    """A default as the export writes values: text, or a list of text for a many-valued field."""
    if value is None:
        return None
    return [str(v) for v in value] if isinstance(value, (list, tuple)) else str(value)


def _legend(scheme) -> list[dict]:
    """The statuses the scheme declares, which luria's index explains above its table; none when it declares
    none, as luria then writes no legend (`statuses.legend`)."""
    from luria import statuses, vocabularies
    return [{"value": k, "label": vocabularies.label_of(m, k), "blurb": str(m.get("blurb", ""))}
            for k, m in statuses.declared(scheme).items()]


def _about(v) -> dict | None:
    """A vocabulary's account of itself, as luria's value page heads itself with it: its label, or its name in
    code; None when it has no blurb, since luria's page then says nothing (`vocabularies.value_context`)."""
    if not v.blurb:
        return None
    return {"label": v.label or f"`{v.name}`", "blurb": v.blurb}


def describe(root: Path) -> dict:
    cfg = config.load(Path(root))
    schemes = {}
    for prefix, s in cfg.schemes.items():
        schemes[prefix] = {
            "title": s.title or prefix,
            # Where a value page links: the documents' directory, the index, and the successor field.
            # luria 3.0 writes no index and names none: a value page links the publication's own then.
            "dir": cfg.rel(s.dir),
            "index": cfg.rel(s.index_path) if s.render == "index" and hasattr(s, "index_path") else "",
            "successor": s.successor or "",
            # What a scheme read as one page needs (scheme-document.js): the field naming what shaped each
            # document, and where luria wrote the page for a `render: document` scheme.
            "influence": s.influence or "", "output": cfg.rel(s.output) if s.output else "",
            # What luria's index page is written from (`adr_index.render_index`).
            "render": s.render or "", "stub": cfg.rel(s.stub) if s.stub.exists() else "",
            "axis": s.axis or "", "grouped": list(s.grouped_fields), "legend": _legend(s),
            # luria's own value views; luria 3.0 has none (`value_view` is gone with `views:`).
            "value_pages": {f: cfg.rel(v.output) for f in s.grouped_fields
                            if (v := _value_view(cfg, prefix, f)) is not None},
            "blurb": " ".join((s.blurb or "").split()),
            # A sourced vocabulary's label and blurb are its scheme's, unless it declares its own (LU-ADR-156).
            "fields": {v.field: {"label": v.label or v.field, "vocabulary": v.name or "",
                                 "blurb": " ".join((v.blurb or "").split()), "many": bool(v.many),
                                 "closed": v.closed is not False, "default": _default(v.default),
                                 "values": _values(v, _groups(s, v.field)), "about": _about(v)}
                       for v in s.vocabularies or ()},
            "plain": {f.field: {"label": f.label or f.field, "type": f.type or "", "many": bool(f.many),
                                "blurb": f.blurb or "", "default": _default(f.default)} for f in s.plain_fields or ()},
        }
        schemes[prefix]["references"] = {
            r.field: {"label": " ".join((r.label or "").split()), "schemes": list(r.scheme or ()),
                      "converse": r.converse or "", "blurb": " ".join((r.blurb or "").split())}
            for r in s.references or ()}
    # Every vocabulary by name, as a composition per term walks it (ADR-026); a sourced term names its document.
    vocabularies = {name: [{"value": str(k), "label": str((m or {}).get("label") or k),
                            "blurb": " ".join(str((m or {}).get("blurb") or "").split()),
                            **({"code": m["code"]} if (m or {}).get("code") else {})}
                           for k, m in (values or {}).items()]
                    for name, values in cfg.vocabularies.items()}
    # luria 3.0 has no `site:` (its site is mantle's, luria ADR-171): the repository's name, which views.yaml
    # `title` overrides.
    site = getattr(cfg, "site", None)
    return {"site": {"title": getattr(site, "title", None) or cfg.root.name}, "schemes": schemes, "chains": _chains(cfg), "patterns": _patterns(cfg),
            "generated": _generated(cfg), "vocabularies": vocabularies, "journals": _journals(cfg)}


def _journals(cfg) -> dict:
    """Each journal as a book layout needs it: its title, blurb, period, and where its entries and books live."""
    return {j.name: {"title": j.title, "blurb": j.blurb or "", "granularity": j.granularity,
                     "dir": str(cfg.rel(j.dir)), "output": str(cfg.rel(j.output))}
            for j in cfg.journals.values()}


def _generated(cfg) -> dict:
    """What luria writes, read off its config as luria's own view templates read it (the 2.x `views._Record`),
    so it says what they said; luria 3.0 has no such record, and none of the chains or views it listed."""
    rel = lambda p: cfg.rel(p) if p else ""  # noqa: E731
    return {"schemes": [{"prefix": s.prefix, "title": s.title or s.prefix, "dir": rel(s.dir), "output": rel(s.output),
                         "render": s.render or ""} for s in cfg.schemes.values()],
            "journals": [{"name": j.name, "title": str(j.title or ""), "output": rel(j.output)}
                         for j in cfg.journals.values()],
            "chains": [{"name": c.name, "title": c.title, "output": out} for c in cfg.chains.values()
                       if (out := _output(cfg, c))],
            "views": [{"name": v.name, "output": rel(v.output)} for v in getattr(cfg, "views", {}).values()],
            # luria 3.0 writes no status reports (luria ADR-171), and once it retires `paths.docs` neither the
            # record description nor the configuration reference (luria ADR-180): no path for any, so "".
            "paths": {"reports": rel(getattr(cfg, "reports", None)), "record": rel(getattr(cfg, "record_doc", None)),
                      "configuration": rel(getattr(cfg, "config_doc", None))}}


def _chains(cfg) -> dict:
    """Each declared chain as the config states it: what a graph view walks, and where luria writes its page
    ("" when luria writes none and a publication binding says where the page goes)."""
    return {name: {"scheme": c.scheme, "relation": list(c.relation), "sibling": c.sibling or "",
                   "invariant": c.invariant or "", "facet_by": list(c.facet_by), "title": c.title or name,
                   "blurb": " ".join((c.blurb or "").split()), "output": _output(cfg, c)}
            for name, c in cfg.chains.items()}


def _value_view(cfg, prefix: str, field: str):
    """luria's view of a field's values, before 3.0 removed `views:` (luria ADR-171); None after."""
    find = getattr(cfg, "value_view", None)
    return find(prefix, field) if find else None


def _output(cfg, declared) -> str:
    """Where luria wrote a chain's or a pattern's page; "" when it writes none, as 3.0 never does."""
    output = getattr(declared, "output", None)
    return cfg.rel(output) if output else ""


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
        entry = {"match": " ".join(p.match.split()), "output": _output(cfg, p),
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
