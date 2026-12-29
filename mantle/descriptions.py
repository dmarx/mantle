# mantle/descriptions.py
"""What a record's configuration says each field and relation means, for the
page to show beside its name: the manifest's `descriptions`.

A scheme's fields, plain fields and references are one namespace to a reader,
so they are one table here: {scheme: {field: text}}. A field the record
doesn't describe is absent, and the page then marks nothing.
"""

from __future__ import annotations


def field_descriptions(record: dict) -> dict[str, dict[str, str]]:
    """Each scheme's described fields and relations, from `record_meta.describe`."""
    out = {}
    for scheme, spec in record["schemes"].items():
        # A field a vocabulary types and the record also reads as a relation is described as the relation.
        found = {name: text for kind in ("fields", "plain", "references")
                 for name, d in (spec.get(kind) or {}).items() if (text := " ".join((d.get("blurb") or "").split()))}
        if found:
            out[scheme] = found
    return out
