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
      principles:
        layout: scheme-document  # a scheme read as one page (scheme-document.js)
        scheme: DP
        output: docs/design-principles.md
      record:
        layout: record-description  # what this record is configured to be (record-description.js)
        output: docs/record.md
      configuration:
        layout: configuration-reference  # luria's schema, in luria's tree (configuration-reference.js)
        output: docs/configuration.md
      lineage:
        layout: chain          # a chain's lines (graph_sql.py, graph-layout.js)
        chain: lineage
        output: docs/lineage.md
      adr-tags:
        layout: value-page     # one file per value of a field (value-page.js)
        each: ADR.tags         # SCHEME.field
        output: docs/decisions/tags/{term}.md
      lines:
        layout: template       # an .mdx or .jsx file of the repository (scripts/templates.mjs, ADR-tmpy9oim)
        template: templates/line.mdx
        each: lines            # optional: a file per term of a vocabulary
        output: docs/lines/{term}.md
      docs-index:
        layout: docs-index     # a list of the pages the other bindings write (docs-index.js)
        output: docs/README.md
        stub: record/docs.stub # optional: prose around the list, which goes where `{views}` is
      docs:
        layout: documents      # each document of a scheme, to the file it names (documents.js)
        scheme: DOC
        field: path            # optional: the frontmatter field naming the file (default `path`)
    queries:
      principles-in-force:     # the name a passage's `query:` gives
        select: documents      # documents of one scheme, as a list of links
        scheme: DP
        group: in_force        # optional: a group of the scheme's `status`
      generated-files:
        select: generated      # the files luria writes (record-meta's `generated`)
      open-questions:
        select: sql            # with a `layout`, what a passage shows; with none, a template's rows
        sql: SELECT code, title FROM docs WHERE scheme = 'QUESTION'

Resolved here, from views.yaml and record-meta.json, into the manifest's
`publication`, which `scripts/publish.mjs` writes the files from. A key, a
layout, a selection, a scheme or a group this does not know is refused by
name before anything is written (DP-007). A group becomes the statuses in
it, so the query needs no record-meta.
"""
from __future__ import annotations

import re

from mantle.graph_sql import held_sql

LAYOUT_KEYS = {"composition": {"output", "layout", "root", "each"}, "template": {"output", "layout", "template", "each"}, "value-page": {"output", "layout", "each"},
               "scheme-index": {"output", "layout", "scheme"}, "scheme-document": {"output", "layout", "scheme"},
               "record-description": {"output", "layout"}, "configuration-reference": {"output", "layout"},
               "chain": {"output", "layout", "chain"}, "outline": {"output", "layout", "patterns"},
               "journal-book": {"output", "layout", "journal"}, "documents": {"layout", "scheme", "field"},
               "docs-index": {"output", "layout", "stub"}}
QUERY_KEYS = {"documents": {"select", "scheme", "group"}, "generated": {"select"},
              "sql": {"select", "sql", "layout", "columns", "item", "again", "by", "heading", "level", "intro", "then", "empty", "members"}}
# What each layout of a `select: sql` query takes (sql-layout.js), and what it must name.
SQL_LAYOUTS = {"table": ({"layout", "columns", "empty"}, "columns"), "list": ({"layout", "item", "empty"}, "item"), "lines": ({"layout", "item", "empty"}, "item"),
               "sections": ({"layout", "by", "heading", "level", "intro", "then", "empty", "members"}, "by"),
               "tree": ({"layout", "item", "again", "heading", "level", "empty"}, "item")}
PAGE_KEYS = {"root", "template", "each", "title", "list", "graph"}  # `graph` is neighbourhood.py's
PAGE_LISTS = ("lines", "inline", "none")  # how Browse lists the pages of a page per term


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
    if layout == "documents":
        return _documents(name, spec, record)
    output = str(spec.get("output") or "")
    if not output or output.startswith("/") or ".." in output.split("/"):
        raise ValueError(f"files.{name}: `output` must be a path relative to the record's root, not `{output}`")
    if layout == "value-page":
        return _value_page(name, spec, output, record)
    if layout == "scheme-index":
        return _scheme_index(name, spec, output, record)
    if layout in ("record-description", "configuration-reference"):
        # The facts are the export's (make_data.attach_descriptions); views.yaml says only where the page goes.
        return {"name": name, "output": output, "layout": layout}
    if layout == "scheme-document":
        return _scheme_document(name, spec, output, record)
    if layout in ("chain", "outline"):
        return _graph(name, layout, spec, output, record)
    if layout == "journal-book":
        return _journal_book(name, spec, output, record)
    if layout == "docs-index":
        # Its entries are every other binding's, so `resolve_publication` fills them in once all are read.
        stub = str(spec.get("stub") or "")
        if stub.startswith("/") or ".." in stub.split("/"):
            raise ValueError(f"files.{name}: `stub` must be a path relative to the record's root, not `{stub}`")
        return {"name": name, "output": output, "layout": "docs-index", "stub": stub, "entries": []}
    return {"name": name, "output": output, "layout": layout, **_composed(f"files.{name}", spec, output, record)}


def _documents(name: str, spec: dict, record: dict) -> dict:
    """Each document of `scheme` written to the file its frontmatter's `field` names: where each one goes
    is the document's to say, so it is read at publish time, and refused there by name (documents.js)."""
    prefix = str(spec.get("scheme") or "")
    if not prefix:
        raise ValueError(f"files.{name}: a documents binding names no `scheme`: the scheme whose documents it writes")
    if prefix not in record["schemes"]:
        raise ValueError(f"files.{name}: scheme `{prefix}` is not one of this record's: {', '.join(record['schemes'])}")
    field = str(spec.get("field") or "path")
    if not re.fullmatch(r"[A-Za-z_][\w-]*", field):
        raise ValueError(f"files.{name}: `field` names a frontmatter field, not `{field}`")
    return {"name": name, "layout": "documents", "scheme": prefix, "field": field}


def _composed(where: str, spec: dict, output: str | None, record: dict) -> dict:
    """A composition's root, or a template's file (ADR-tmpy9oim), and, with `each: VOCABULARY`, the terms it is laid out once for (ADR-026). `root:
    term` lays each term out from its own document, for a vocabulary read off a scheme's documents."""
    if spec.get("template"):
        if spec.get("root"):
            raise ValueError(f"{where}: names both a `root` passage and a `template`; a page is laid out from one")
        out = {"template": template_path(where, str(spec["template"]))}
    elif spec.get("layout") == "template":
        raise ValueError(f"{where}: a template layout names no `template`, a file of the repository")
    elif not spec.get("root"):
        raise ValueError(f"{where}: a composition names no `root` passage")
    else:
        out = {"root": str(spec["root"])}
    each = spec.get("each")
    if output is not None and "{term}" in output and not each:
        raise ValueError(f"{where}: `{{term}}` in its `output` but no `each`: the vocabulary it is written once per term of")
    if not each:
        if out.get("root") == "term":
            raise ValueError(f"{where}: `root: term` names the root of each term's page, so it needs an `each`")
        return out
    vocabularies = record.get("vocabularies", {})
    if each not in vocabularies:
        raise ValueError(f"{where}: vocabulary `{each}` is not one of this record's: {', '.join(sorted(vocabularies))}")
    if output is not None and "{term}" not in output.rpartition("/")[2]:
        raise ValueError(f"{where}: a composition per term writes one file per term, so its file name names `{{term}}`")
    terms = [{**t, "vocabulary": each} for t in vocabularies[each]]
    if out.get("root") == "term" and not all(t.get("code") for t in terms):
        raise ValueError(f"{where}: `root: term` needs a vocabulary read off a scheme's documents; `{each}` is not")
    return {**out, "each": each, "terms": terms}


def template_path(where: str, path: str) -> str:
    if path.startswith("/") or ".." in path.split("/") or not path.endswith((".mdx", ".jsx")):
        raise ValueError(f"{where}: a template is an .mdx or .jsx file of the repository, by its path from the root, not `{path}`")
    return path


def _page(name: str, spec: dict, record: dict) -> dict:
    """A composition the site shows at `#/page/NAME`, or `#/page/NAME/TERM` once per term (ADR-026)."""
    extra = set(spec) - PAGE_KEYS
    if extra:
        raise ValueError(f"pages.{name}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a page; "
                         f"the keys are {', '.join(sorted(PAGE_KEYS))}")
    listed = spec.get("list", "lines")
    if listed not in PAGE_LISTS:
        raise ValueError(f"pages.{name}: `list` says how Browse lists it: {', '.join(PAGE_LISTS)}, not `{listed}`")
    return {"name": name, **_composed(f"pages.{name}", spec, None, record), "title": str(spec.get("title") or name), "list": listed}


def page_sources(publication: dict, paths: dict[str, str]) -> None:
    """Say on each of `pages` which file its source link opens: the document defining its term, since what a reader
    would mend there is about the term, else the template or the root passage it is laid out from."""
    for page in publication.get("pages", []):
        page["source"] = page.get("template") or paths.get(page["root"], "")
        for term in page.get("terms", []):
            term["source"] = paths.get(term.get("code") or "", "") or page["source"]


def _sql_layout(where: str, spec: dict) -> dict:
    layout = spec.get("layout")
    if layout not in SQL_LAYOUTS:
        raise ValueError(f"{where}: layout `{layout}` is not one of {', '.join(SQL_LAYOUTS)}")
    keys, needs = SQL_LAYOUTS[layout]
    extra = set(spec) - keys
    if extra:
        raise ValueError(f"{where}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a {layout} layout; "
                         f"the keys are {', '.join(sorted(keys))}")
    if not spec.get(needs):
        raise ValueError(f"{where}: a {layout} layout names its `{needs}`")
    out = dict(spec)
    if layout == "table" and not all(isinstance(c, dict) and set(c) == {"header", "value"} for c in spec["columns"]):
        raise ValueError(f"{where}: each column is a `header` and a `value`, such as {{header: status, value: '{{status}}'}}")
    if layout == "sections":
        if spec.get("then"):
            out["then"] = _sql_layout(f"{where} then", spec["then"])
    return out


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
    # A field no vocabulary declares is grouped by the values its documents hold, as luria grouped it (an
    # axis, or a plain `tags`): open, with no declared values.
    grouped = set(scheme["fields"]) | set(scheme.get("grouped") or ())
    if field not in grouped:
        raise ValueError(f"files.{name}: `{field}` is not a field {prefix} groups by; those are "
                         f"{', '.join(sorted(grouped)) or 'none'}")
    declared = scheme["fields"].get(field) or {
        "label": field, "vocabulary": "", "blurb": "", "about": None, **OPEN_FIELD}
    return {"name": name, "output": output, "layout": "value-page",
            "scheme": {"prefix": prefix, "dir": scheme["dir"], "index": scheme["index"],
                       "successor": scheme["successor"]},
            "field": {"name": field, **declared}}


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


# A field the scheme groups by and no vocabulary declares: open, many, no default, no declared values.
OPEN_FIELD = {"closed": False, "many": True, "default": None, "values": []}


def _scheme_index(name: str, spec: dict, output: str, record: dict) -> dict:
    """A scheme's index page, laid out as luria's `luria index` wrote it until 3.0. Its grouped fields come axis first; a field
    no vocabulary declares is open with no declared values, as luria reads it. `valuePages` is filled in by
    `resolve_publication`, which sees every binding."""
    prefix = spec.get("scheme")
    if not prefix:
        raise ValueError(f"files.{name}: a scheme index names no `scheme`")
    scheme = record["schemes"].get(prefix)
    if scheme is None:
        raise ValueError(f"files.{name}: scheme `{prefix}` is not one of this record's: {', '.join(record['schemes'])}")
    fields = [{"name": f, **{k: scheme["fields"].get(f, OPEN_FIELD)[k] for k in ("closed", "many", "default", "values")}}
              for f in scheme["grouped"]]
    return {"name": name, "output": output, "layout": "scheme-index",
            "scheme": {"prefix": prefix, **{k: scheme[k] for k in ("dir", "index", "successor", "axis", "legend", "stub")}},
            "fields": fields, "valuePages": dict(scheme["value_pages"])}


def _scheme_of(name: str, spec: dict, record: dict, kind: str) -> tuple[str, dict]:
    prefix = spec.get("scheme")
    if not prefix:
        raise ValueError(f"files.{name}: a {kind} names no `scheme`")
    scheme = record["schemes"].get(prefix)
    if scheme is None:
        raise ValueError(f"files.{name}: scheme `{prefix}` is not one of this record's: {', '.join(record['schemes'])}")
    return prefix, scheme


def _scheme_document(name: str, spec: dict, output: str, record: dict) -> dict:
    """A scheme read as one page, as luria's `render: document` wrote it (scheme-document.js): every
    document's body in order, below the stub's prose."""
    prefix, scheme = _scheme_of(name, spec, record, "scheme document")
    return {"name": name, "output": output, "layout": "scheme-document",
            "scheme": {"prefix": prefix, **{k: scheme[k] for k in ("dir", "successor", "influence", "stub")}}}


def _journal_book(name: str, spec: dict, output: str, record: dict) -> dict:
    """A journal's books and its index, written into the directory `output` names, as luria's `index` wrote
    them: one book per period and a README. The binding owns that directory."""
    journal = spec.get("journal")
    if not journal:
        raise ValueError(f"files.{name}: a journal-book binding names no `journal`")
    journals = record.get("journals", {})
    if journal not in journals:
        raise ValueError(f"files.{name}: journal `{journal}` is not one of this record's: {', '.join(journals) or 'none'}")
    if output.endswith(".md"):
        raise ValueError(f"files.{name}: a journal's books are a directory of files, so `output` names the "
                         f"directory, not `{output}`")
    j = journals[journal]
    return {"name": name, "output": output.rstrip("/"), "layout": "journal-book",
            "journal": {"name": journal, **{k: j[k] for k in ("title", "blurb", "granularity", "dir")}}}


def _query(name: str, spec: dict, record: dict) -> dict:
    select = spec.get("select")
    if select not in QUERY_KEYS:
        raise ValueError(f"queries.{name}: selects `{select}`; a query selects one of {', '.join(QUERY_KEYS)}")
    extra = set(spec) - QUERY_KEYS[select]
    if extra and select != "sql":  # a sql query's layout names its own keys (_sql_layout)
        raise ValueError(f"queries.{name}: {', '.join(f'`{k}`' for k in sorted(extra))} is not a key of a "
                         f"`{select}` query")
    if select == "generated":
        return {"select": "generated"}
    if select == "sql":
        if not spec.get("sql"):
            raise ValueError(f"queries.{name}: a `sql` query names no `sql`")
        given = {k: v for k, v in spec.items() if k not in ("select", "sql")}
        layout = _sql_layout(f"queries.{name}", given) if given else {}  # without one, the rows are a template's
        return {"select": "sql", "sql": _groups(name, str(spec["sql"]), record), **layout}
    scheme = spec.get("scheme")
    if scheme not in record["schemes"]:
        raise ValueError(f"queries.{name}: scheme `{scheme}` is not one of this record's: "
                         f"{', '.join(record['schemes'])}")
    out = {"select": "documents", "scheme": scheme}
    if spec.get("group"):
        out["statuses"] = _statuses(name, scheme, spec["group"], record)
    return out


def _statuses(name: str, scheme: str, group: str, record: dict) -> list[str]:
    """The statuses in a group the record declares on a scheme's `status`, refused by name when it declares none."""
    if scheme not in record["schemes"]:
        raise ValueError(f"queries.{name}: scheme `{scheme}` is not one of this record's: {', '.join(record['schemes'])}")
    values = (record["schemes"][scheme]["fields"].get("status") or {}).get("values", [])
    statuses = [v["value"] for v in values if group in v.get("groups", ())]
    if not statuses:
        groups = sorted({g for v in values for g in v.get("groups", ())})
        raise ValueError(f"queries.{name}: group `{group}` is not declared on {scheme}'s status"
                         f"{'; its groups are ' + ', '.join(groups) if groups else ', which declares none'}")
    return statuses


# The tables publish.mjs loads itself, and `held` and `groups`, which a record's `tables:` may not shadow.
OWN_TABLES = {"docs", "nodes", "edges", "vals", "terms", "held", "groups", "citations"}


def _groups(name: str, sql: str, record: dict) -> str:
    """`sql` with each `:group(SCHEME.group)` replaced by the group's statuses as a SQL list."""
    return re.sub(r":group\((\w+)\.(\w+)\)",
                  lambda m: "(" + ", ".join(_sql_literal(v) for v in _statuses(name, m[1], m[2], record)) + ")", sql)


def groups_sql(record: dict) -> str:
    """`groups` as one statement: a row (scheme, field, name, value) for each value of each group the record
    declares on a scheme's field. A record that declares none still gets the table, with no rows."""
    rows = [(prefix, field, group, v["value"])
            for prefix, scheme in record["schemes"].items()
            for field, spec in (scheme.get("fields") or {}).items()
            for v in spec.get("values", []) for group in v.get("groups", ())]
    if not rows:
        return ("SELECT NULL::VARCHAR AS scheme, NULL::VARCHAR AS field, NULL::VARCHAR AS name, "
                "NULL::VARCHAR AS value WHERE false")
    values = ", ".join("(" + ", ".join(_sql_literal(x) for x in r) + ")" for r in sorted(rows))
    return f"SELECT * FROM (VALUES {values}) t(scheme, field, name, value)"


def _tables(spec: dict, record: dict) -> dict[str, str]:
    """`tables:`: named SQL, created as tables before any query runs, each once, so queries share it (ADR-026)."""
    out = {}
    for name, sql in (spec or {}).items():
        if name in OWN_TABLES:
            raise ValueError(f"tables: `{name}` is one of mantle's own tables ({', '.join(sorted(OWN_TABLES))}); name it otherwise")
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
            raise ValueError(f"tables: `{name}` is not a SQL name: letters, digits and underscores")
        if not sql:
            raise ValueError(f"tables: `{name}` names no SQL")
        out[name] = _groups(f"tables.{name}", str(sql), record)
    return out


def _sql_literal(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def resolve_publication(spec: dict, record: dict) -> dict:
    files = [_file(n, s or {}, record) for n, s in (spec.get("files") or {}).items()]
    queries = {n: _query(n, s or {}, record) for n, s in (spec.get("queries") or {}).items()}
    # An index links each value to its page: luria's view's, or this publication's own value-page binding.
    # And a value page links back to its index: the one this publication binds for the scheme, since luria
    # 3.0 writes none and names none (luria ADR-171).
    indexes = {f["scheme"]["prefix"]: f["output"] for f in files if f["layout"] == "scheme-index"}
    for f in files:
        if f["layout"] == "scheme-index":
            f["valuePages"].update({v["field"]["name"]: v["output"] for v in files
                                    if v["layout"] == "value-page" and v["scheme"]["prefix"] == f["scheme"]["prefix"]})
        if f["layout"] == "value-page" and f["scheme"]["prefix"] in indexes:
            f["scheme"]["index"] = indexes[f["scheme"]["prefix"]]
    for f in files:
        if f["layout"] == "docs-index":
            f["entries"] = [e for g in files if (e := _docs_entry(g, record)) is not None]
    out = {"files": files, "queries": queries}
    if spec.get("tables") or any(q["select"] == "sql" for q in queries.values()):
        # `held` first: each relation read from either side, the reading chains and patterns start from,
        # so a query never copies the record's converses (graph_sql.held_cte).
        # `groups` next: each field's groups per scheme, so a query selects a group in each scheme's own words.
        out["tables"] = {"held": held_sql(record), "groups": groups_sql(record), **_tables(spec.get("tables"), record)}
    if record.get("vocabularies"):
        out["vocabularies"] = record["vocabularies"]  # the `terms` table SQL reads (ADR-026)
    if spec.get("pages"):
        out["pages"] = [_page(n, s or {}, record) for n, s in spec["pages"].items()]
    if any(q["select"] == "generated" for q in queries.values()):
        out["generated"] = record["generated"]
    if "site" in spec:
        out["site"] = _site(spec["site"])
    return out


# What a docs index says a page is, where the binding alone says (a scheme's or journal's page says its own).
DOCS_WORDS = {
    "record-description": ("The record", "the shape this project gave its record: the document families, where "
                           "each is filed, and what to type to file one"),
    "configuration-reference": ("Configuration reference", "every key `luria.yaml` can hold, with its default"),
}


def _docs_entry(f: dict, record: dict) -> dict | None:
    """One line of a docs index for binding `f`, or None for one that has no single page to link: a value
    page (its index links it), a `documents` binding (each document names its own file), a composition per
    term, and a docs index itself."""
    layout = f["layout"]
    if layout in ("value-page", "documents", "docs-index") or (layout in ("composition", "template") and f.get("each")):
        return None
    if layout in ("scheme-index", "scheme-document"):
        scheme = record["schemes"][f["scheme"]["prefix"]]
        return {"label": scheme.get("title") or f["scheme"]["prefix"], "output": f["output"],
                "blurb": scheme.get("blurb") or ""}
    if layout == "journal-book":
        return {"label": f["journal"]["title"], "output": f"{f['output']}/README.md",
                "blurb": " ".join((f["journal"].get("blurb") or "").split())}
    if layout in DOCS_WORDS:
        label, blurb = DOCS_WORDS[layout]
        return {"label": label, "output": f["output"], "blurb": blurb}
    if layout in ("chain", "outline"):
        return {"label": f["view"].get("title") or f["name"], "output": f["output"], "blurb": ""}
    return {"label": f["name"], "output": f["output"], "blurb": ""}


def _site(url) -> str:
    """`site:`, the published site's URL, against which a file writes a link to one of the site's routes
    (`#/page/...`, ADR-026). An absolute http(s) URL ending in `/`, so a route is appended to it as written."""
    if not (isinstance(url, str) and re.match(r"https?://", url) and url.endswith("/")):
        raise ValueError(f"site: {url!r} is not the site's URL: give an absolute http(s) URL ending in `/`, "
                         "such as https://example.org/record/")
    return url
