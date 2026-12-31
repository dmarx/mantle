# mantle/search_fields.py
"""Which fields search reads (ADR-021), and which its results can be filtered by
(ADR-032): views.yaml's `search`.

    search:
      fields: [summary, keywords]
      filters: [scheme, status, tags]

A document is indexed as its title, then these fields' values in the order
named, then its body. Without `search` the list is `[summary]`, which is
what search read before it could be set; `[]` indexes title and body alone.
A name must be one a scheme declares or a document carries, so a misspelt
field is refused rather than indexing nothing. `title` and `body` are
always read, so naming either is refused too: `body` is the free text
beneath the frontmatter, never a field.

`filters` names the fields a reader can filter results by, in the order they
are offered; without it, `[scheme]`, a document's kind, and `[]` offers none.
Each is a menu of the field's values with how many documents hold each. A
reader may pick several: a result holds any of the values picked in one menu,
and satisfies every menu. A name is held to the same rule as a search field's,
and may not be one the search's own address uses (`q`, `page`).
"""
from __future__ import annotations

DEFAULT = ["summary"]
ALWAYS = ("title", "body")  # read for every document, whatever `fields` says
FILTERS = ["scheme"]
KEYS = ("fields", "filters")
# What a search's address already says (src/core/search-route.js), and what no two documents share.
NOT_FILTERS = ("engine", "q", "like", "boost", "near", "hops", "page", "code", "title", "body")


def _spec(config: dict) -> dict:
    spec = config.get("search")
    if spec is None:
        return {}
    if not isinstance(spec, dict):
        raise ValueError("views.yaml: `search` maps `fields` to a list of fields")
    if stray := sorted(set(spec) - set(KEYS)):
        raise ValueError(f"views.yaml: `{stray[0]}` is not a search key ({', '.join(KEYS)})")
    return spec


def _known(meta: dict, carried: set[str]) -> set[str]:
    return {f for s in meta["schemes"].values() for f in (*s["fields"], *s["plain"])} | carried


def resolve_filters(config: dict, meta: dict, carried: set[str]) -> list[str]:
    """The fields results can be filtered by, in the order offered."""
    names = _spec(config).get("filters", FILTERS)
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        raise ValueError("views.yaml: search.filters must be a list of field names")
    known = _known(meta, carried) | {"scheme"}
    for name in names:
        if name in NOT_FILTERS:
            raise ValueError(f"views.yaml: search.filters can't name `{name}`")
        if names.count(name) > 1:
            raise ValueError(f"views.yaml: search.filters: `{name}` is named twice")
        if name not in known:
            raise ValueError(f"views.yaml: search filter `{name}` is neither declared by a scheme nor carried by a document")
    return list(names)


def resolve_search(config: dict, meta: dict, carried: set[str]) -> list[str]:
    """The fields to index, in order; `carried` is every field some document writes."""
    spec = _spec(config)
    names = spec.get("fields", DEFAULT)
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        raise ValueError("views.yaml: search.fields must be a list of field names")
    known = _known(meta, carried)
    seen: set[str] = set()
    for name in names:
        if name in ALWAYS:
            raise ValueError(f"views.yaml: search.fields names `{name}`, but `{name}` is always indexed "
                             f"(a document is read as its title, the fields named, and its body)")
        if name in seen:
            raise ValueError(f"views.yaml: search.fields: `{name}` is named twice")
        if name not in known:
            raise ValueError(f"views.yaml: search field `{name}` is neither declared by a scheme nor carried by a document")
        seen.add(name)
    return list(names)
