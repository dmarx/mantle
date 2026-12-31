# mantle/read_sets.py
"""What each binding of a publication reads, worked out statically (ADR-033, dmarx/mantle#128).

A binding's read set is what its files could change with:

- `paths`: files it reads whole. A composition's passages, walked from its root (or each term's
  document) down `parts:` and `preface:`; a stub; `luria.yaml` for the record description and the
  configuration reference; a sourced vocabulary's term documents, where it reads `terms` or is laid
  out per term.
- `prefixes`: directories it reads whole: a journal's entries, luria's own tree for the reference.
- `schemes`: schemes every document of which it may read: a scheme a layout names, a `documents`
  query's scheme, and a scheme a query's SQL (or a table it reads, transitively) names as a quoted
  prefix or code (`'EXEC'`, `'EXEC-%'`, `'SEC-004'`).
- `every_document`: SQL that reads the record's own tables (`docs`, `nodes`, `edges`, `vals`,
  `held`) and names no scheme may read any document.
- `every_path`: SQL that reads `citations` may change with any file that cites.
- `slice`: the part of the resolved publication (publication.py) publish.mjs lays it out from: its
  own entry, the queries its passages name, the tables those read, and the vocabularies, `generated`
  and `site` where it reads them. Comparing a base's slice with the head's is how a configuration
  edit, in views.yaml or in what record-meta reads of luria.yaml, selects only the bindings it reaches.

An over-approximation by design: a binding listed that comes out unchanged costs one regenerated
file, and its diff says so. What it does not see: a document renamed or moved changes the links to
it in any file that cites its code; a scheme named in SQL is taken as the scheme read, so a join
through `nodes` to a document of a scheme the SQL never names is missed. Recorded read sets (each
composition logging what it read) are the precise later stage; so is comparing documents by content
digest, through luria's per-file fact cache (`luria/fact_cache.py`), rather than by changed path.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# The tables publish.mjs loads from the record itself: each may hold any document's rows.
RECORD_TABLES = ("docs", "nodes", "edges", "vals", "held")


@dataclass
class ReadSet:
    paths: set[str] = field(default_factory=set)
    prefixes: set[str] = field(default_factory=set)
    schemes: set[str] = field(default_factory=set)
    every_document: bool = False
    every_path: bool = False
    slice: dict = field(default_factory=dict)


def schemes_named(sql: str, schemes) -> set[str]:
    """The schemes `sql` names as a quoted prefix, or as the prefix of a quoted code or code pattern."""
    known = set(schemes)
    return {m for m in re.findall(r"'([A-Z][A-Z0-9_]*)(?:'|-)", sql) if m in known}


def _words(sql: str, names) -> set[str]:
    return {n for n in names if re.search(rf"(?<![\w.]){re.escape(n)}\b", sql)}


def _sql_reads(sqls: list[str], tables: dict[str, str], schemes, rs: ReadSet) -> dict[str, str]:
    """Fill `rs` from `sqls` and the tables they read, transitively; return those tables."""
    read: dict[str, str] = {}
    todo = list(sqls)
    while todo:
        sql = todo.pop()
        for name in sorted(_words(sql, tables) - set(read)):
            read[name] = tables[name]
            todo.append(tables[name])
    texts = [*sqls, *read.values()]
    named = set().union(*(schemes_named(s, schemes) for s in texts))
    rs.schemes |= named
    own = set().union(*(_words(s, RECORD_TABLES) for s in texts)) | ({"held"} & set(read))
    if own and not named:
        rs.every_document = True
    if any(_words(s, ("citations", "journal_entries")) for s in texts):
        rs.every_path = True
    if any(_words(s, ("terms",)) for s in texts):
        rs.slice["vocabularies"] = None  # filled by the caller
    return read


def _term_paths(vocabularies, documents) -> set[str]:
    return {documents[t["code"]]["path"] for terms in vocabularies.values() for t in terms
            if t.get("code") in documents}


def _walk(roots: list[str], documents: dict, rs: ReadSet) -> list[str]:
    """Each passage's path, down parts and prefaces; the query names they give, in order met."""
    seen, queries, todo = set(), [], list(roots)
    while todo:
        code = todo.pop(0)
        if code in seen or code not in documents:
            continue  # a missing passage is publish.mjs's to refuse by name
        seen.add(code)
        doc = documents[code]
        rs.paths.add(doc["path"])
        fm = doc.get("frontmatter") or {}
        queries += [q for q in [fm.get("query") or []] for q in ([q] if isinstance(q, str) else q)]
        todo += list(fm.get("preface") or []) + list(fm.get("parts") or [])
    return list(dict.fromkeys(queries))


def _composition(f: dict, publication: dict, documents: dict, schemes, rs: ReadSet) -> None:
    terms = f.get("terms") or []
    roots = [t["code"] for t in terms if t.get("code")] if f["root"] == "term" else [f["root"]]
    names = _walk(roots, documents, rs)
    queries = {n: publication.get("queries", {})[n] for n in names if n in publication.get("queries", {})}
    rs.slice["queries"] = queries
    for q in queries.values():
        if q["select"] == "documents":
            rs.schemes.add(q["scheme"])
        if q["select"] == "generated":
            rs.slice["generated"] = publication.get("generated")
    sqls = [q["sql"] for q in queries.values() if q["select"] == "sql"]
    rs.slice["tables"] = _sql_reads(sqls, publication.get("tables", {}), schemes, rs)
    if terms or "vocabularies" in rs.slice:
        vocabularies = publication.get("vocabularies", {})
        rs.slice["vocabularies"] = vocabularies
        rs.paths |= _term_paths(vocabularies, documents)


def read_set(f: dict, publication: dict, documents: dict, schemes) -> ReadSet:
    rs = ReadSet(slice={"file": f, "site": publication.get("site")})
    layout = f["layout"]
    if layout == "composition":
        _composition(f, publication, documents, schemes, rs)
    elif layout in ("scheme-index", "scheme-document", "value-page"):
        rs.schemes.add(f["scheme"]["prefix"])
        if f["scheme"].get("stub"):
            rs.paths.add(f["scheme"]["stub"])
    elif layout == "documents":
        rs.schemes.add(f["scheme"])
    elif layout == "docs-index":
        if f.get("stub"):
            rs.paths.add(f["stub"])
    elif layout == "journal-book":
        rs.prefixes.add(f["journal"]["dir"].rstrip("/") + "/")
    elif layout in ("record-description", "configuration-reference"):
        # Laid out from the export's description of the configuration, which luria works out from luria.yaml.
        rs.paths.add("luria.yaml")
        if layout == "configuration-reference":
            rs.prefixes.add("luria/")
    elif layout in ("chain", "outline"):
        view = f["view"]
        if view.get("scheme"):
            rs.schemes.add(view["scheme"])
        _sql_reads([view["sql"], *(view.get("counts") or [])], {}, schemes, rs)
    else:
        # A layout this does not know reads, for all it can tell, everything (DP-002's safe polarity).
        rs.every_document = rs.every_path = True
    return rs


def read_sets(publication: dict, documents: dict, schemes) -> dict[str, ReadSet]:
    """Each binding's read set, by name. `documents` is the export's, by code: {path, scheme, frontmatter}."""
    return {f["name"]: read_set(f, publication, documents, schemes) for f in publication.get("files", [])}
