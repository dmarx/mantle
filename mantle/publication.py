# mantle/publication.py
"""views.yaml's markdown files and the queries their passages name (MA-ADR-025).

    files:
      bootloader:              # a binding's name
        output: CLAUDE.md      # relative to the record's root
        layout: composition    # a tree of passages (compose.js)
        root: SEC-001          # the passage the composition is walked from
      adr-index:
        layout: scheme-index   # a scheme's index page (scheme-index.js)
        scheme: ADR
        output: docs/decisions/README.md
      lineage:
        layout: chain          # a chain's lines (graph_sql.py, graph-layout.js)
        chain: lineage
        output: docs/lineage.md
      adr-tags:
        layout: value-page     # one file per value of a field (value-page.js)
        each: ADR.tags         # SCHEME.field
        output: docs/decisions/tags/{term}.md
    queries:
      principles-in-force:     # the name a passage's `query:` gives
        select: documents      # documents of one scheme, as a list of links
        scheme: DP
        group: in_force        # optional: a group of the scheme's `status`
      generated-files:
        select: generated      # the files luria writes (record-meta's `generated`)

Resolved here, from views.yaml and record-meta.json, into the manifest's
`publication`, which `scripts/publish.mjs` writes the files from. A key, a
layout, a selection, a scheme or a group this does not know is refused by
name before anything is written (DP-007). A group becomes the statuses in
it, so the query needs no record-meta.
"""
from __future__ import annotations

LAYOUT_KEYS = {"composition": {"output", "layout", "root"}, "value-page": {"output", "layout", "each"},
               "scheme-index": {"output", "layout", "scheme"},
               "chain": {"output", "layout", "chain"}, "outline": {"output", "layout", "patterns"}}
QUERY_KEYS = {"documents": {"select", "scheme", "group"}, "generated": {"select"}}


def _file(name: str, spec: dict, record: dict) -> dict:
    layout = spec.get("layout")
    if layout not in LAYOUT_KEYS:
        raise ValueError(f"files.{name}: layout `{layout}` is not one mantle writes; the layouts are "
                         f"{', '.join(LAYOUT_KEYS)}")
    keys = LAYOUT_KEYS[layout]
    extra = set(spec) - keys
    if extra:
        raise ValueError(f"files.{name}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a "
                         f"{layout} binding; the keys are {', '.join(sorted(keys))}")
    output = str(spec.get("output") or "")
    if not output or output.startswith("/") or ".." in output.split("/"):
        raise ValueError(f"files.{name}: `output` must be a path relative to the record's root, not `{output}`")
    if layout == "value-page":
        return _value_page(name, spec, output, record)
    if layout == "scheme-index":
        return _scheme_index(name, spec, output, record)
    if layout in ("chain", "outline"):
        return _graph(name, layout, spec, output, record)
    if not spec.get("root"):
        raise ValueError(f"files.{name}: a composition names no `root` passage")
    return {"name": name, "output": output, "layout": "composition", "root": str(spec["root"])}


def _value_page(name: str, spec: dict, output: str, record: dict) -> dict:
    """One file per value of `each: SCHEME.field`, at `output` with `{term}` the value: the page luria's
    `luria:scheme-value.md.j2` view writes. The field's values and the scheme's paths come with it."""
    if "{term}" not in output:
        raise ValueError(f"files.{name}: a value page writes one file per value, so `output` names `{{term}}`")
    # The binding owns the directory its pages land in, and sweeps a retired value's page from it, so the
    # value is in the file's name and nowhere above it.
    if "{term}" in output.rpartition("/")[0]:
        raise ValueError(f"files.{name}: `{{term}}` belongs in the file's name, not in its directory: `{output}`")
    each = str(spec.get("each") or "")
    prefix, _, field = each.partition(".")
    if not field:
        raise ValueError(f"files.{name}: a value page names no `each`: the field it expands over, as SCHEME.field")
    scheme = record["schemes"].get(prefix)
    if scheme is None:
        raise ValueError(f"files.{name}: scheme `{prefix}` is not one of this record's: {', '.join(record['schemes'])}")
    if field not in scheme["fields"]:
        raise ValueError(f"files.{name}: `{field}` is not a vocabulary field of {prefix}; its fields are "
                         f"{', '.join(scheme['fields']) or 'none'}")
    return {"name": name, "output": output, "layout": "value-page",
            "scheme": {"prefix": prefix, "dir": scheme["dir"], "index": scheme["index"],
                       "successor": scheme["successor"]},
            "field": {"name": field, **scheme["fields"][field]}}


def _graph(name: str, layout: str, spec: dict, output: str, record: dict) -> dict:
    """A chain's lines, or patterns' outline, written where the binding says: the same query and layout the
    page's graph route runs (graph_sql.py, graph-layout.js). What the chain walks and what a pattern matches
    are luria's declarations; only where the page lands is the publication's (luria ADR-171)."""
    from mantle import graph_sql
    if layout == "chain":
        chain = spec.get("chain")
        if not chain:
            raise ValueError(f"files.{name}: a chain binding names no `chain`")
        if chain not in record.get("chains", {}):
            raise ValueError(f"files.{name}: chain `{chain}` is not one luria.yaml declares: "
                             f"{', '.join(record.get('chains', {})) or 'none'}")
        view = {**graph_sql.chain_view(record, chain), "output": output}
    else:
        names = [str(n) for n in spec.get("patterns") or []]
        if not names:
            raise ValueError(f"files.{name}: an outline names no `patterns`")
        for n in names:
            if n not in record.get("patterns", {}):
                raise ValueError(f"files.{name}: pattern `{n}` is not one luria.yaml declares: "
                                 f"{', '.join(record.get('patterns', {})) or 'none'}")
        view = graph_sql.outline_view(record, names, output)
    return {"name": name, "output": output, "layout": layout, "view": view}


def _scheme_index(name: str, spec: dict, output: str, record: dict) -> dict:
    """A scheme's index page, as luria's `luria index` writes it. Its grouped fields come axis first; a field
    no vocabulary declares is open with no declared values, as luria reads it. `valuePages` is filled in by
    `resolve_publication`, which sees every binding."""
    prefix = spec.get("scheme")
    if not prefix:
        raise ValueError(f"files.{name}: a scheme index names no `scheme`")
    scheme = record["schemes"].get(prefix)
    if scheme is None:
        raise ValueError(f"files.{name}: scheme `{prefix}` is not one of this record's: {', '.join(record['schemes'])}")
    open_field = {"closed": False, "many": True, "default": None, "values": []}
    fields = [{"name": f, **{k: scheme["fields"].get(f, open_field)[k] for k in ("closed", "many", "default", "values")}}
              for f in scheme["grouped"]]
    return {"name": name, "output": output, "layout": "scheme-index",
            "scheme": {"prefix": prefix, **{k: scheme[k] for k in ("dir", "index", "successor", "axis", "legend", "stub")}},
            "fields": fields, "valuePages": dict(scheme["value_pages"])}


def _query(name: str, spec: dict, record: dict) -> dict:
    select = spec.get("select")
    if select not in QUERY_KEYS:
        raise ValueError(f"queries.{name}: selects `{select}`; a query selects one of {', '.join(QUERY_KEYS)}")
    extra = set(spec) - QUERY_KEYS[select]
    if extra:
        raise ValueError(f"queries.{name}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a "
                         f"`{select}` query")
    if select == "generated":
        return {"select": "generated"}
    scheme = spec.get("scheme")
    if scheme not in record["schemes"]:
        raise ValueError(f"queries.{name}: scheme `{scheme}` is not one of this record's: "
                         f"{', '.join(record['schemes'])}")
    out = {"select": "documents", "scheme": scheme}
    if spec.get("group"):
        values = (record["schemes"][scheme]["fields"].get("status") or {}).get("values", [])
        statuses = [v["value"] for v in values if spec["group"] in v.get("groups", ())]
        if not statuses:
            groups = sorted({g for v in values for g in v.get("groups", ())})
            raise ValueError(f"queries.{name}: group `{spec['group']}` is not declared on {scheme}'s status"
                             f"{'; its groups are ' + ', '.join(groups) if groups else ', which declares none'}")
        out["statuses"] = statuses
    return out


def resolve_publication(spec: dict, record: dict) -> dict:
    files = [_file(n, s or {}, record) for n, s in (spec.get("files") or {}).items()]
    queries = {n: _query(n, s or {}, record) for n, s in (spec.get("queries") or {}).items()}
    # An index links each value to its page: luria's view's, or this publication's own value-page binding.
    for f in files:
        if f["layout"] == "scheme-index":
            f["valuePages"].update({v["field"]["name"]: v["output"] for v in files
                                    if v["layout"] == "value-page" and v["scheme"]["prefix"] == f["scheme"]["prefix"]})
    out = {"files": files, "queries": queries}
    if any(q["select"] == "generated" for q in queries.values()):
        out["generated"] = record["generated"]
    return out
