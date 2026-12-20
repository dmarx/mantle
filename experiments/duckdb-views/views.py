# experiments/duckdb-views/views.py
"""The site's list views: views.yaml, resolved against the record's schemes.

Every scheme of the record gets a list view from `default`; an entry under
`schemes` replaces any of its keys for that scheme. Titles, blurbs and the
labels of filter values come from the record (record_meta.py), never from
views.yaml, so the site cannot call a scheme something the record doesn't.

- `columns`: what the table shows. `code` links and sorts by number;
  `title` links. A column is sortable when it is also in `sorts`.
- `sorts`: each costs one copy of the view's rows, ranked that way.
- `filters`: single-valued vocabulary fields (and `status`). Each costs a
  further copy per sort, ranked by the field first, so a filtered page is
  a rank range like any other.

A name must be a document column, a field the scheme declares, or one its
documents carry. A field a document leaves out has its declared default,
as luria reads it. A scheme's own entry naming anything else is refused by
name (DP-001). A `default` name a scheme lacks is left out of that
scheme's view, and reported through `dropped`: the default is a
suggestion to every scheme, not a claim about each. A vocabulary
field sorts in the record's declared order; an integer field as a number;
anything else as text. Ties go to the lower number, nulls last.
"""

from __future__ import annotations

from dataclasses import dataclass, field

BUILTIN = {"number": "#", "code": "Code", "title": "Title", "status": "Status", "date": "Date", "summary": "Summary"}
DOCUMENT_COLUMNS = {"number", "code", "title", "status", "date"}  # in the export's documents table


@dataclass(frozen=True)
class Column:
    name: str
    label: str
    sort: str | None  # the sort a header click asks for, or None


@dataclass(frozen=True)
class Filter:
    field: str
    label: str
    values: list[dict]  # declared {value, label, blurb}, in order; [] when undeclared


@dataclass(frozen=True)
class View:
    name: str
    scheme: str
    title: str
    blurb: str
    columns: list[Column]
    sorts: list[str]
    filters: list[Filter]
    vocab: dict[str, list[str]] = field(default_factory=dict)  # field -> declared values, for sorting
    integers: frozenset[str] = frozenset()
    defaults: dict[str, str] = field(default_factory=dict)  # single-valued field -> its value when unwritten


def _label(name: str, scheme: dict) -> str:
    if name in BUILTIN:
        return BUILTIN[name]
    plain = scheme["plain"].get(name, {})
    return plain.get("label") or name.replace("_", " ").capitalize()


def resolve(config: dict, meta: dict, present: dict[str, set[str]], dropped=lambda message: None) -> list[View]:
    """One View per scheme of the record, in the record's order."""
    schemes = meta["schemes"]
    for name in config.get("schemes") or {}:
        if name not in schemes:
            raise ValueError(f"views.yaml names scheme `{name}`, which the record does not have "
                             f"({', '.join(schemes)})")
    views = []
    for prefix, scheme in schemes.items():
        own = (config.get("schemes") or {}).get(prefix) or {}
        spec = {**config["default"], **own}
        known = DOCUMENT_COLUMNS | set(scheme["fields"]) | set(scheme["plain"]) | present.get(prefix, set())
        for kind in ("columns", "sorts", "filters"):
            if kind not in own:
                for name in [n for n in spec.get(kind) or [] if n not in known]:
                    dropped(f"{prefix}: default {kind[:-1]} `{name}` left out: no document of the scheme carries it")
                spec[kind] = [n for n in spec.get(kind) or [] if n in known]
            for name in spec.get(kind) or []:
                if name not in known:
                    raise ValueError(f"{prefix}: {kind[:-1]} `{name}` is neither a document field, nor one the "
                                     f"scheme declares, nor one its documents carry")
        filters = []
        for name in spec.get("filters") or []:
            vocab = scheme["fields"].get(name)
            if vocab is None and name != "status":
                raise ValueError(f"{prefix}: filter `{name}` is not a vocabulary field, so it has no values to choose from")
            if vocab and vocab["many"]:
                raise ValueError(f"{prefix}: filter `{name}` takes many values; a document would sit in several "
                                 f"groups, and a filter is one rank range")
            filters.append(Filter(name, _label(name, scheme), list(vocab["values"]) if vocab else []))
        sorts = list(spec.get("sorts") or [])
        columns = [Column(c, _label(c, scheme), ("number" if c == "code" else c) if ("number" if c == "code" else c) in sorts
                          else None) for c in spec["columns"]]
        views.append(View(prefix, prefix, scheme["title"], scheme["blurb"], columns, sorts, filters,
                          vocab={f: [v["value"] for v in x["values"]] for f, x in scheme["fields"].items()
                                 if not x["many"] and x["values"]},
                          integers=frozenset(f for f, x in scheme["plain"].items() if x.get("type") == "integer"),
                          defaults={f: x["default"] for f, x in {**scheme["fields"], **scheme["plain"]}.items()
                                    if isinstance(x.get("default"), str)}))
    return views


def ident(name: str) -> str:
    return '"' + name.replace('"', '""') + '"'


def literal(text: str) -> str:
    return "'" + text.replace("'", "''") + "'"


def sort_key(view: View, name: str) -> str:
    """The SQL expression a view's rows rank by for `name`."""
    if name in view.vocab:
        cases = " ".join(f"WHEN {literal(v)} THEN {i}" for i, v in enumerate(view.vocab[name]))
        return f"CASE {ident(name)} {cases} END"
    if name in view.integers:
        return f"TRY_CAST({ident(name)} AS BIGINT)"
    return ident(name)
