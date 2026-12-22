# mantle/search_fields.py
"""Which fields search reads (ADR-021): views.yaml's `search`.

    search:
      fields: [summary, keywords]

A document is indexed as its title, then these fields' values in the order
named, then its body. Without `search` the list is `[summary]`, which is
what search read before it could be set; `[]` indexes title and body alone.
A name must be one a scheme declares or a document carries, so a misspelt
field is refused rather than indexing nothing. `title` and `body` are
always read, so naming either is refused too: `body` is the free text
beneath the frontmatter, never a field.
"""
from __future__ import annotations

DEFAULT = ["summary"]
ALWAYS = ("title", "body")  # read for every document, whatever `fields` says
KEYS = ("fields",)


def resolve_search(config: dict, meta: dict, carried: set[str]) -> list[str]:
    """The fields to index, in order; `carried` is every field some document writes."""
    spec = config.get("search")
    if spec is None:
        return list(DEFAULT)
    if not isinstance(spec, dict):
        raise ValueError("views.yaml: `search` maps `fields` to a list of fields")
    if stray := sorted(set(spec) - set(KEYS)):
        raise ValueError(f"views.yaml: `{stray[0]}` is not a search key ({', '.join(KEYS)})")
    names = spec.get("fields", DEFAULT)
    if not isinstance(names, list) or not all(isinstance(n, str) for n in names):
        raise ValueError("views.yaml: search.fields must be a list of field names")
    declared = {f for s in meta["schemes"].values() for f in (*s["fields"], *s["plain"])}
    seen: set[str] = set()
    for name in names:
        if name in ALWAYS:
            raise ValueError(f"views.yaml: search.fields names `{name}`, but `{name}` is always indexed "
                             f"(a document is read as its title, the fields named, and its body)")
        if name in seen:
            raise ValueError(f"views.yaml: search.fields: `{name}` is named twice")
        if name not in declared | carried:
            raise ValueError(f"views.yaml: search field `{name}` is neither declared by a scheme nor carried by a document")
        seen.add(name)
    return list(names)
