# mantle/publication.py
"""views.yaml's markdown files and the queries their passages name (MA-ADR-025).

    files:
      bootloader:              # a binding's name
        output: CLAUDE.md      # relative to the record's root
        layout: composition    # the only file layout yet
        root: SEC-001          # the passage the composition is walked from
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

FILE_KEYS = {"output", "layout", "root"}
QUERY_KEYS = {"documents": {"select", "scheme", "group"}, "generated": {"select"}}


def _file(name: str, spec: dict) -> dict:
    extra = set(spec) - FILE_KEYS
    if extra:
        raise ValueError(f"files.{name}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a file "
                         f"binding; the keys are {', '.join(sorted(FILE_KEYS))}")
    output = str(spec.get("output") or "")
    if not output or output.startswith("/") or ".." in output.split("/"):
        raise ValueError(f"files.{name}: `output` must be a path relative to the record's root, not `{output}`")
    if spec.get("layout") != "composition":
        raise ValueError(f"files.{name}: layout `{spec.get('layout')}` is not one mantle writes; the layouts are composition")
    if not spec.get("root"):
        raise ValueError(f"files.{name}: a composition names no `root` passage")
    return {"name": name, "output": output, "layout": "composition", "root": str(spec["root"])}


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
    files = [_file(n, s or {}) for n, s in (spec.get("files") or {}).items()]
    queries = {n: _query(n, s or {}, record) for n, s in (spec.get("queries") or {}).items()}
    out = {"files": files, "queries": queries}
    if any(q["select"] == "generated" for q in queries.values()):
        out["generated"] = record["generated"]
    return out
