# mantle/descriptions.py
"""What a record says each field, relation and vocabulary value means, for the
page to show beside it: the manifest's `descriptions` and `meanings`.

A scheme's fields, plain fields and references are one namespace to a reader,
so the page looks a name
up among both. One the record doesn't describe is absent, and gets no mark.

A value's meaning is its vocabulary's, so it is written once per vocabulary,
and `fields` says which one each scheme's field draws from. A value sourced
from a scheme's document (LU-ADR-156) carries that document's code; luria
reads its description off the document, and mantle takes what luria read.
"""

from __future__ import annotations


def field_descriptions(record: dict) -> dict[str, dict[str, dict[str, str]]]:
    """Each scheme's described names, from `record_meta.describe`: {scheme: {fields: {name: text}, relations:
    {name: text}}}. The two are apart because a site may note one and not the other (notes.py)."""
    out = {}
    for scheme, spec in record["schemes"].items():
        said = {kind: {name: text for name, d in (spec.get(kind) or {}).items()
                       if (text := " ".join((d.get("blurb") or "").split()))} for kind in ("fields", "plain", "references")}
        found = {"fields": {**said["fields"], **said["plain"]}, "relations": said["references"]}
        if any(found.values()):
            out[scheme] = found
    return out


def field_labels(record: dict) -> dict[str, dict[str, str]]:
    """What a document's page calls each field and relation: {scheme: {name: label}}. A plain field or a
    relation goes by its declared label; a vocabulary field's label is its vocabulary's title ("Synthesis
    statuses"), not the field's name, so it goes by its key in words, as does any name with no label."""
    words = lambda name: name.replace("_", " ")
    out = {}
    for scheme, spec in record["schemes"].items():
        names = {name: words(name) for name in spec.get("fields") or {}}
        for kind in ("plain", "references"):
            names.update({name: (d or {}).get("label") or words(name) for name, d in (spec.get(kind) or {}).items()})
        if names:
            out[scheme] = names
    return out


def value_meanings(record: dict) -> dict[str, dict]:
    """{fields: {scheme: {field: vocabulary}}, values: {vocabulary: {value: {text, label?, code?}}}}, for the
    values the record describes. `label` is there when it says something the value doesn't."""
    fields: dict[str, dict[str, str]] = {}
    values: dict[str, dict[str, dict]] = {}
    for scheme, spec in record["schemes"].items():
        for field, declared in (spec.get("fields") or {}).items():
            name = declared.get("vocabulary") or f"{scheme}.{field}"
            if name not in values:
                values[name] = {v["value"]: _meaning(v, text) for v in declared.get("values") or []
                                if (text := " ".join((v.get("blurb") or "").split()))}
            if values[name]:
                fields.setdefault(scheme, {})[field] = name
    return {"fields": fields, "values": {name: v for name, v in values.items() if v}}


def _meaning(v: dict, text: str) -> dict:
    label = v.get("label") or ""
    return {"text": text, **({"label": label} if label.lower() not in ("", v["value"].lower()) else {}),
            **({"code": v["code"]} if v.get("code") else {})}
