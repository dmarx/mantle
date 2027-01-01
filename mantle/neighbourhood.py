# mantle/neighbourhood.py
"""views.yaml's `graph`: how a document's page draws the document among what
it is linked to (ADR-029).

    graph:                      # optional; `graph: false` draws none
      max_nodes: 14             # linked documents shown, the best connected of them; 0 for all of them
      min_nodes: 2              # with fewer, no graph
      height: 300               # pixels
      wheel: zoom               # what scrolling over the graph does: `zoom` it, or scroll the `page` (then ctrl or cmd zooms)
      hide_relations: []        # relations that don't count as a link here
      label_by: code            # the field each node is labelled with
      label_length: 24          # characters a label is cut to
      hover_by: title           # what is shown when the pointer rests on a node: a field, or a format over several, as
                                # "{title} ({status})", which is written as `hover`'s is (hover.py). `null` shows nothing
      color_by: null            # a field; `scheme` is a document's kind
      colors: {}                # a value's colour, as {CLAIM: "#4e79a7"}
      palette: null             # colours for the other values, each its own: a name, as `tab10` or `distinct`, one in
                                # `palettes`, or a list (palettes.py)
      size_by: null             # a field holding a number, or `links`, how many documents it is linked to
      sizes: [5, 11]            # smallest and largest node, in pixels
      shape_by: []              # fields a reader can pick from under "Shape by" in the Options menu, as [tags, line]:
                                # every value has a mark, and a node wears one for each it holds. None, no such list
      controls: []              # sliders in an Options menu on the graph, in this order: max_nodes, label_length,
                                # node_size, edge_width, edge_opacity, edge_curvature. None, no menu. `max_nodes`
                                # lets a reader move that cutoff, up to all there are, on a graph it cuts something from
      tools: []                 # tools a reader can pick beside the cursor, in this order, as [expand, undo]: what a click
                                # on a node does. `expand` adds what it is linked to, `max_nodes` at a time, and `collapse`
                                # takes that back; `deep-expand` and `deep-contract` do so over many nodes; `delete`, `sweep`
                                # and `blow-leaves` remove; `undo` is a button. A tool with parameters takes them as
                                # {deep-expand: {spiderDepth: 2}}. None, no buttons
      legend:                   # what the colours and shapes mean, listed under the graph; `false` lists nothing
        fields: null            # the fields it lists, of `color_by` and `shape_by`, as [scheme]. Unset, all of them
        labels: {}              # what to call a field, as {scheme: Kind}, instead of the record's label for it
        names: {}               # what to call its values, as {scheme: {LIT: Papers}}
        self: This document     # what to call the document the page is about, in its own colour; `false` leaves it out
    schemes:
      LINE:
        graph: {max_nodes: 8}   # a scheme's own pages: the keys that differ, or `false`
    manuscripts:
      dir: scratch/manuscripts
      graph: true               # a graph on each chapter, of the documents it cites: `true` for the settings above,
                                # or the keys that differ. None unless asked for
    pages:
      account:
        root: SEC-001
        graph: {max_nodes: 30}  # the same, on a composition's page, or on each of its pages when it has one a term

A chapter or a page is no document, so its graph has none in the middle, and
two documents in it are joined by a citation as well as by a declared link.
`graph: false` at the top leaves these to start from the defaults.

The values above are the defaults. A field is one of the export's columns
(`code`, `title`, `status`, `date`, `number`, `scheme`) or of the
documents' frontmatter; one holding several values is read by its first,
except by `shape_by`, which reads them all.
A value takes the colour `colors` gives it, else its pill's (`fields`,
ADR-016), else one of the palette's, else the page's link colour. A setting that
names nothing, or would change nothing, is refused by name (DP-007).

What the bindings read is written to `graph.marks.parquet` (code, scheme,
links, a column per field, a column `hover.FORMAT` per `hover_by` format, filled in, and a list column
`shape.FIELD` per `shape_by` field). With the default bindings the page has it
all already, and no file is written.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

from .hover import FIELD, hover_text
from .palettes import assign, palette_of, palettes_of
from .views import DOCUMENT_COLUMNS

DEFAULTS = {"max_nodes": 14, "min_nodes": 2, "height": 300, "wheel": "zoom", "hide_relations": [], "label_by": "code", "label_length": 24,
            "hover_by": "title", "color_by": None, "colors": {}, "palette": None, "size_by": None, "sizes": [5, 11], "shape_by": [], "controls": [], "tools": [],
            "legend": {"fields": None, "labels": {}, "names": {}, "self": "This document"}}
COUNTS = ("max_nodes", "min_nodes", "height", "label_length")
BINDINGS = ("label_by", "hover_by", "color_by", "size_by")
CONTROLS = ("max_nodes", "label_length", "node_size", "edge_width", "edge_opacity", "edge_curvature")  # src/core/neighbourhood.js says what each does
# The tools strata-g's viewer has beside the cursor, each with its parameters. tests/graph-tools.test.js holds this to
# the viewer in src/vendor, and reads it as JSON.
TOOLS = {
    "expand": ["expandObjectLimit"], "collapse": [], "deep-expand": ["spiderMode", "spiderDepth", "depthLimit", "spiderBudget", "expandObjectLimit"],
    "deep-contract": [], "blow-leaves": [], "sweep": [], "delete": [], "undo": []
}
SHAPE = "shape."  # before a field's name, the column holding all its values
HOVER = "hover."  # before a `hover_by` format, the column holding it filled in
LINKS = "links"  # `size_by` only: a count, not a field
ON_PAGE = {"code", "title"}  # what the page knows of a linked document without the file


def _own(where: str, value) -> dict | None:
    """What a `graph` key says: its settings, or None for no graph."""
    if value is False or value is None:
        return None
    if value is True:
        return {}
    if not isinstance(value, dict):
        raise ValueError(f"{where} is a mapping of settings, or false for no graph")
    if stray := sorted(set(value) - set(DEFAULTS)):
        raise ValueError(f"{where}: `{stray[0]}` is not a graph setting ({', '.join(DEFAULTS)})")
    return value


def _is_format(value) -> bool:
    return isinstance(value, str) and "{" in value


def _whole(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and value >= 1


def _tool(where: str, given) -> dict:
    """A tool as the viewer takes it, `{key, params}`, from its name or `{name: {parameter: value}}`."""
    if isinstance(given, str):
        return {"key": given, "params": {}}
    if not (isinstance(given, dict) and len(given) == 1 and isinstance(params := next(iter(given.values())), dict)):
        raise ValueError(f"{where}: a tool is its name, or its name and parameters as {{deep-expand: {{spiderDepth: 2}}}}, not {given!r}")
    key = next(iter(given))
    if key in TOOLS and (stray := [p for p in params if p not in TOOLS[key]]):
        raise ValueError(f"{where}.{key}: `{stray[0]}` is not a parameter ({', '.join(TOOLS[key]) or 'it has none'})")
    return {"key": key, "params": params}


def _check(where: str, own: dict, known: set[str], relations: set[str]) -> None:
    """Refuse a setting of `own` that can't mean anything."""
    for key in COUNTS:
        if key == "max_nodes" and own.get(key) == 0 and not isinstance(own[key], bool):
            continue  # no cutoff
        if key in own and not _whole(own[key]):
            raise ValueError(f"{where}.{key} is a whole number, 1 or more{", or 0 for no cutoff" if key == "max_nodes" else ""}, not {own[key]!r}")
    if own.get("wheel", "zoom") not in ("zoom", "page"):
        raise ValueError(f"{where}.wheel is what scrolling over the graph does, zoom or page, not {own['wheel']!r}")
    for key in BINDINGS:
        name = own.get(key)
        if key == "hover_by" and _is_format(name):
            named = FIELD.findall(name)
            if stray := [f for f in named if f not in known]:
                raise ValueError(f"{where}.hover_by names `{{{stray[0]}}}`, a field no document has ({', '.join(sorted(known))})")
            if not named:
                raise ValueError(f"{where}.hover_by is a field, or a format naming some in braces, as \"{{title}} ({{status}})\", not {name!r}")
        elif name is None:
            if key in own and key == "label_by":
                raise ValueError(f"{where}.{key} names a field; the default is `{DEFAULTS[key]}`")
        elif key == "size_by" and name in ("code", "title", "scheme"):
            raise ValueError(f"{where}.size_by names `{name}`, which holds no number")
        elif name not in known and not (key == "size_by" and name == LINKS):
            raise ValueError(f"{where}.{key} names `{name}`, a field no document has ({', '.join(sorted(known))})")
    if "colors" in own:
        colors = own["colors"]
        if not isinstance(colors, dict) or not all(isinstance(c, str) and c.strip() for c in colors.values()):
            raise ValueError(f"{where}.colors maps a value to a colour, as {{Active: green}}")
    if "hide_relations" in own:
        hidden = own["hide_relations"]
        if not isinstance(hidden, list):
            raise ValueError(f"{where}.hide_relations is a list of relations")
        if stray := [r for r in hidden if r not in relations]:
            raise ValueError(f"{where}.hide_relations: `{stray[0]}` is not a relation ({', '.join(sorted(relations))})")
    if "shape_by" in own:
        fields = own["shape_by"]
        if not isinstance(fields, list):
            raise ValueError(f"{where}.shape_by is a list of the fields a reader can pick from, as [tags]")
        if stray := [f for f in fields if f not in known]:
            raise ValueError(f"{where}.shape_by names `{stray[0]}`, a field no document has ({', '.join(sorted(known))})")
        if twice := [f for f in fields if fields.count(f) > 1]:
            raise ValueError(f"{where}.shape_by names `{twice[0]}` twice")
        if alone := [f for f in fields if f in ("code", "title", "number")]:
            raise ValueError(f"{where}.shape_by names `{alone[0]}`, which no two documents share")
    for key, kind, known_ones in (("controls", "control", CONTROLS), ("tools", "tool", TOOLS)):
        if key not in own:
            continue
        given = own[key]
        if key == "tools" and isinstance(given, list):
            given = [_tool(f"{where}.tools", t)["key"] for t in given]
        if not isinstance(given, list):
            raise ValueError(f"{where}.{key} is a list ({', '.join(known_ones)})")
        if stray := [c for c in given if c not in known_ones]:
            raise ValueError(f"{where}.{key}: `{stray[0]}` is not a {kind} ({', '.join(known_ones)})")
        if twice := [c for c in given if given.count(c) > 1]:
            raise ValueError(f"{where}.{key} names `{twice[0]}` twice")
    if "legend" in own:
        _check_legend(f"{where}.legend", own["legend"], known)
    if "sizes" in own:
        sizes = own["sizes"]
        if not (isinstance(sizes, list) and len(sizes) == 2 and all(_whole(s) for s in sizes) and sizes[0] <= sizes[1]):
            raise ValueError(f"{where}.sizes is the smallest and largest node, as [5, 11]")


def _check_legend(where: str, legend, known: set[str]) -> None:
    if isinstance(legend, bool) or legend is None:
        return
    if not isinstance(legend, dict):
        raise ValueError(f"{where} is a mapping of settings, or false for none")
    if stray := sorted(set(legend) - set(DEFAULTS["legend"])):
        raise ValueError(f"{where}: `{stray[0]}` is not a legend setting ({', '.join(DEFAULTS['legend'])})")
    fields, labels, names = legend.get("fields"), legend.get("labels", {}), legend.get("names", {})
    if fields is not None and not isinstance(fields, list):
        raise ValueError(f"{where}.fields is a list of fields, as [scheme]")
    if not isinstance(labels, dict) or not all(isinstance(v, str) for v in labels.values()):
        raise ValueError(f"{where}.labels maps a field to what to call it, as {{scheme: Kind}}")
    if not isinstance(names, dict) or not all(
            isinstance(v, dict) and all(isinstance(n, str) and n.strip() for n in v.values()) for v in names.values()):
        raise ValueError(f"{where}.names maps a field to names for its values, as {{scheme: {{LIT: Papers}}}}")
    for key, given in (("fields", fields or []), ("labels", labels), ("names", names)):
        if stray := [f for f in given if f not in known]:
            raise ValueError(f"{where}.{key} names `{stray[0]}`, a field no document has ({', '.join(sorted(known))})")
    own = legend.get("self")
    if not (own is None or own is False or isinstance(own, str) and own.strip()):
        raise ValueError(f"{where}.self is what to call the document itself, or false to leave it out")


def _legend_of(where: str, legend, graph: dict, schemes: dict) -> dict | None:
    """A graph's legend with its defaults, or None for none. A field it names has to be drawn by this graph."""
    if legend is False or legend is None:
        return None
    given = {} if legend is True else legend
    drawn = [f for f in dict.fromkeys([graph["color_by"], *graph["shape_by"]]) if f]
    for key in ("fields", "labels", "names"):
        if stray := [f for f in given.get(key) or () if f not in drawn]:
            raise ValueError(f"{where}.{key} names `{stray[0]}`, which the graph shows by neither colour nor shape"
                             f" ({', '.join(drawn) or 'it has no color_by or shape_by'})")
    if stray := sorted(set((given.get("names") or {}).get("scheme", {})) - set(schemes)):
        raise ValueError(f"{where}.names.scheme: `{stray[0]}` is not a scheme ({', '.join(schemes)})")
    return {**DEFAULTS["legend"], **given,
            "names": {f: {str(v): n for v, n in names.items()} for f, names in (given.get("names") or {}).items()}}


def _together(where: str, graph: dict, display: dict, schemes: dict) -> None:
    """Refuse settings that are each fine and mean nothing together."""
    if 0 < graph["max_nodes"] < graph["min_nodes"]:
        raise ValueError(f"{where}: min_nodes ({graph['min_nodes']}) is more than max_nodes ({graph['max_nodes']})")
    field = graph["color_by"]
    for key in ("palette", "colors"):
        if field is None and graph[key]:
            raise ValueError(f"{where}: `{key}` needs a `color_by`")
    if field == "scheme" and (stray := sorted(set(graph["colors"]) - set(schemes))):
        raise ValueError(f"{where}.colors: `{stray[0]}` is not a scheme ({', '.join(schemes)})")
    coloured = any(how.get("palette") or any(s.get("color") for s in how.get("values", {}).values())
                   for how in (fields.get(field) or {} for fields in display.values()))
    if field is not None and not (graph["palette"] or graph["colors"] or coloured):
        raise ValueError(f"{where}: `color_by: {field}` has no colours; give `colors` or a `palette`, or colour `{field}` under `fields`")


def _reader(config: dict, record: dict, present: dict[str, set[str]], display: dict, linked: set[str]):
    """What reads one `graph` key: (where it is, its value, the settings it starts from) -> its settings, or None for no graph."""
    schemes = record["schemes"]
    known = DOCUMENT_COLUMNS | {"scheme"} | {f for s, spec in schemes.items()
                                             for f in (*spec["fields"], *spec["plain"], *present.get(s, ()))}
    relations = set(linked) | {r for spec in schemes.values() for r in spec.get("references") or {}}
    palettes = palettes_of(config)

    def settings(where: str, value, base: dict | None) -> dict | None:
        own = _own(where, value)
        if own is None:
            return None
        _check(where, own, known, relations)
        graph = {**(base or DEFAULTS), **own}
        if "tools" in own:
            graph["tools"] = [_tool(f"{where}.tools", t) for t in own["tools"]]
            if own["tools"] and all(t["key"] == "undo" for t in graph["tools"]):
                raise ValueError(f"{where}.tools: `undo` needs a tool to undo")
        if own.get("palette") is not None:
            graph["palette"] = palette_of(f"{where}.palette", own["palette"], palettes)
        graph["colors"] = {str(value): color for value, color in graph["colors"].items()}
        _together(where, graph, display, schemes)
        if "legend" in own:
            graph["legend"] = _legend_of(f"{where}.legend", own["legend"], graph, schemes)
        return graph

    return settings


def _coloured(graph: dict | None, record: dict, display: dict) -> dict | None:
    """`graph` with the colours its palette gives. Last, since a graph that starts from another may change what they avoid."""
    if not graph or not graph["palette"]:
        return graph
    field, schemes = graph["color_by"], record["schemes"]
    members = list(schemes) if field == "scheme" else [
        v["value"] for s in schemes.values() for v in (s["fields"].get(field) or {}).get("values", ())]
    pills = {v: style["color"] for how in display.values() for v, style in (how.get(field) or {}).get("values", {}).items()
             if "color" in style}
    return {**graph, **assign(graph["palette"], members, {**pills, **graph["colors"]}, "views.yaml: graph")}


def resolve_neighbourhood(config: dict, record: dict, present: dict[str, set[str]], display: dict,
                          linked: set[str] = frozenset()) -> dict[str, dict]:
    """scheme -> the settings its documents' graphs are drawn with; a scheme with no graph is left out.
    `linked` is the relations the edges carry: a vocabulary read off a scheme makes some no reference declares."""
    settings = _reader(config, record, present, display, linked)
    site = settings("views.yaml: graph", config.get("graph", True), None)
    out = {}
    for scheme in record["schemes"]:
        entry = (config.get("schemes") or {}).get(scheme)
        graph = (settings(f"views.yaml: schemes.{scheme}.graph", entry["graph"], site)
                 if isinstance(entry, dict) and "graph" in entry else site)
        if graph:
            out[scheme] = _coloured(graph, record, display)
    return out


def resolve_cited(config: dict, record: dict, present: dict[str, set[str]], display: dict,
                  linked: set[str] = frozenset()) -> dict:
    """The settings of the graphs drawn of what a text cites: `manuscripts`, for every chapter, or None, and `pages`,
    by the page's name. Only those that ask for one with a `graph` of their own."""
    settings = _reader(config, record, present, display, linked)
    site = settings("views.yaml: graph", config.get("graph", True), None)
    asked = lambda spec: spec.get("graph", False) if isinstance(spec, dict) else False
    pages = {name: settings(f"views.yaml: pages.{name}.graph", asked(spec), site)
             for name, spec in (config.get("pages") or {}).items()}
    chapters = settings("views.yaml: manuscripts.graph", asked(config.get("manuscripts")), site)
    return {"manuscripts": _coloured(chapters, record, display),
            "pages": {name: _coloured(graph, record, display) for name, graph in pages.items() if graph}}


def field_names(record: dict, graphs: dict[str, dict]) -> dict[str, dict]:
    """{field: {label, names: {value: label}}} for each field some graph shows by colour or shape, as the record
    calls them. `names` holds only the values whose label says something else."""
    out = {}
    for field in sorted({f for g in graphs.values() for f in (g["color_by"], *g["shape_by"]) if f}):
        labels, names = [], {}
        for spec in record["schemes"].values():
            declared = spec["fields"].get(field) or spec["plain"].get(field)
            if not declared:
                continue
            labels.append(declared.get("label") or field.capitalize())
            for v in declared.get("values") or []:
                if v.get("label") and v["label"] != v["value"]:
                    names.setdefault(v["value"], v["label"])
        if field == "scheme":
            names = {s: spec["title"] for s, spec in record["schemes"].items() if spec.get("title")}
        # Schemes that call one field different things share only its name.
        out[field] = {"label": labels[0] if len(set(labels)) == 1 else field.capitalize(), "names": names}
    return out


def _every(value) -> list[str]:
    values = value if isinstance(value, list) else [value]
    return list(dict.fromkeys(str(v) for v in values if v is not None and v != "" and not isinstance(v, dict)))


def _first(value) -> str | None:
    if isinstance(value, list):
        value = next((v for v in value if v is not None), None)
    return None if value is None or value == "" else str(value)


def _number(text: str | None) -> bool:
    try:
        return text is not None and math.isfinite(float(text))
    except ValueError:
        return False


def write_marks(con, graphs: dict[str, dict], target: Path) -> bool:
    """Write `graph.marks.parquet` from the `docs` and `edges` tables; False, writing nothing, when no binding needs it."""
    bound = {g[key] for g in graphs.values() for key in BINDINGS} - {None}
    formats = sorted(b for b in bound if _is_format(b))
    bound -= set(formats)
    shapes = sorted({f for g in graphs.values() for f in g["shape_by"]})
    if not bound - ON_PAGE and not shapes and not formats:
        return False
    fields = sorted(bound - ON_PAGE - {LINKS, "scheme"})
    degree = dict(con.execute("""SELECT a, count(DISTINCT b) FROM (SELECT source AS a, target AS b FROM edges
        UNION ALL SELECT target, source FROM edges) WHERE a <> b GROUP BY a""").fetchall())
    cur = con.execute("SELECT * EXCLUDE (body) FROM docs ORDER BY code")
    names = [d[0] for d in cur.description]
    rows = []
    for values in cur.fetchall():
        doc = dict(zip(names, values))
        every = {**json.loads(doc["frontmatter"] or "{}"), **doc}
        rows.append({"code": doc["code"], "scheme": doc["scheme"], "links": degree.get(doc["code"], 0),
                     **{f: _first(every.get(f)) for f in fields},
                     **{HOVER + f: hover_text(f, doc) for f in formats},
                     **{SHAPE + f: _every(every.get(f)) for f in shapes}})
    for by in sorted({g["size_by"] for g in graphs.values()} - {None, LINKS}):
        if not any(_number(r[by]) for r in rows):
            raise ValueError(f"views.yaml: `size_by: {by}` needs a field holding numbers, and no document's `{by}` is one")
    schema = pa.schema([("code", pa.string()), ("scheme", pa.string()), ("links", pa.int32()), *((f, pa.string()) for f in fields),
                        *((HOVER + f, pa.string()) for f in formats),
                        *((SHAPE + f, pa.list_(pa.string())) for f in shapes)])
    pq.write_table(pa.Table.from_pylist(rows, schema=schema), target / "graph.marks.parquet",
                   compression="zstd", row_group_size=2048)
    return True
