# mantle/views.py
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

- `document`: the document page's layout (ADR-017), merged key by key
  like the rest. `header` is the fields its header line shows, after the
  code; each must take one value. `hide` is the fields its facts leave out.
  The facts show every other field the document carries, but `formerly`,
  luria's bookkeeping, which they always hide. Names follow the same rules
  as `columns`. With no `document`, the header shows nothing and the facts
  hide nothing else.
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
    vocabulary: bool = False  # its values are a vocabulary's, so a list links each where it leads
    many: bool = False  # its cells hold many values, joined ", " in the data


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
    header: list[str] = field(default_factory=list)  # the document page's header line, after the code
    hide: list[str] = field(default_factory=list)  # fields the document page's facts leave out


def _label(name: str, scheme: dict) -> str:
    if name in BUILTIN:
        return BUILTIN[name]
    plain = scheme["plain"].get(name, {})
    return plain.get("label") or name.replace("_", " ").capitalize()


LAYOUT_KEYS = ("header", "hide")
# The document page shows the document's scheme as a fact (it is a column of the
# export, not a frontmatter field); a layout may place or hide it like a field.
LAYOUT_ONLY = {"scheme"}
# Fields every document page hides, whatever the layout says (ADR-017 v4): luria's bookkeeping,
# which says nothing a reader acts on. `formerly` is the temporary codes a document was filed
# under before `luria concretize` numbered it.
ALWAYS_HIDDEN = ("formerly",)


def _layout(prefix: str, default, own, known: set[str], scheme: dict, dropped) -> dict[str, list[str]]:
    """The scheme's document layout: `default`'s, with its own entry's keys replacing them."""
    for doc in (default, own):
        if doc is not None and not isinstance(doc, dict):
            raise ValueError(f"{prefix}: `document` maps `header` and `hide` to lists of fields")
        if stray := sorted(set(doc or {}) - set(LAYOUT_KEYS)):
            raise ValueError(f"{prefix}: `{stray[0]}` is not a document layout key ({', '.join(LAYOUT_KEYS)})")
    out = {}
    for key, noun in (("header", "header field"), ("hide", "hidden field")):
        mine = key in (own or {})
        names = (own if mine else default or {}).get(key) or []
        if not isinstance(names, list):
            raise ValueError(f"{prefix}: document.{key} must be a list of fields")
        if not mine:
            # A default header field a scheme lacks changes its pages, so it is reported. A
            # default hidden field it lacks changes nothing: hiding an absent field is a no-op,
            # so it is skipped quietly (a name no scheme has is refused in `resolve`).
            if key == "header":
                for name in [n for n in names if n not in known]:
                    dropped(f"{prefix}: default {noun} `{name}` left out: no document of the scheme carries it")
            names = [n for n in names if n in known]
        for name in names:
            if name not in known:
                raise ValueError(f"{prefix}: {noun} `{name}` is neither a document field, nor one the "
                                 f"scheme declares, nor one its documents carry")
            declared = scheme["fields"].get(name) or scheme["plain"].get(name) or {}
            if key == "header" and declared.get("many"):
                raise ValueError(f"{prefix}: header field `{name}` takes many values; the header shows one "
                                 f"value per field, so a list field belongs in the facts")
        out[key] = list(names)
    out["hide"] += [name for name in ALWAYS_HIDDEN if name in known and name not in out["hide"]]
    return out


def _check_default_hide(config: dict, schemes: dict, present: dict[str, set[str]]) -> None:
    """A default hidden field must be a field of some scheme: one no scheme declares and no
    document carries is a misspelling, which would otherwise hide nothing anywhere."""
    doc = config["default"].get("document")
    names = doc.get("hide") if isinstance(doc, dict) else None
    if not isinstance(names, list):
        return  # the shape is refused per scheme, in _layout
    anywhere = DOCUMENT_COLUMNS | LAYOUT_ONLY | set().union(
        *(set(s["fields"]) | set(s["plain"]) | present.get(p, set()) for p, s in schemes.items()))
    for name in names:
        if name not in anywhere:
            raise ValueError(f"views.yaml: default hidden field `{name}` is a field of no scheme: none "
                             f"declares it and no document carries it")


# The list view a publication that writes none gets: a record that binds only files still has a site, and a
# column no document carries is left out like any default one.
DEFAULT_LIST = {"columns": ["code", "title", "status"], "sorts": ["number", "title", "status"],
                "filters": ["status"]}


def resolve(config: dict, meta: dict, present: dict[str, set[str]], dropped=lambda message: None) -> list[View]:
    """One View per scheme of the record, in the record's order."""
    config = {**config, "default": {**DEFAULT_LIST, **(config.get("default") or {})}}
    schemes = meta["schemes"]
    for name in config.get("schemes") or {}:
        if name not in schemes:
            raise ValueError(f"views.yaml names scheme `{name}`, which the record does not have "
                             f"({', '.join(schemes)})")
    _check_default_hide(config, schemes, present)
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
        layout = _layout(prefix, config["default"].get("document"), own.get("document"), known | LAYOUT_ONLY, scheme, dropped)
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
                          else None, vocabulary=c in scheme["fields"],
                          many=bool((scheme["fields"].get(c) or scheme["plain"].get(c) or {}).get("many")))
                   for c in spec["columns"]]
        views.append(View(prefix, prefix, scheme["title"], scheme["blurb"], columns, sorts, filters,
                          vocab={f: [v["value"] for v in x["values"]] for f, x in scheme["fields"].items()
                                 if not x["many"] and x["values"]},
                          integers=frozenset(f for f, x in scheme["plain"].items() if x.get("type") == "integer"),
                          defaults={f: x["default"] for f, x in {**scheme["fields"], **scheme["plain"]}.items()
                                    if isinstance(x.get("default"), str)},
                          **layout))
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
