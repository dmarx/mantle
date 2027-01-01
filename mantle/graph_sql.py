# mantle/graph_sql.py
"""luria's graph views — chains and pattern outlines — compiled to SQL that
DuckDB runs on demand, in the browser or in Python (ADR-010).

A view is a query and a layout. This module writes the query: one SQL
statement per view, over three tables any DuckDB can be pointed at,

    nodes(code, scheme, title, status, path)
    edges(source, relation, target)
    vals(code, field, position, value)

returning rows a layout (`src/core/graph-layout.js`) turns into markdown,
with no further reading of the record. What luria decides in Python —
`chains.lines_of`, `views.Context.outline`, `pattern_rules` — is restated
here as relational steps, and checked against luria's rendered pages
(`check-graph.mjs`), not assumed equal.

The input is `record-meta.json` (`record_meta.py`): each reference's
converse, each chain's declaration, and each pattern's parse tree as
luria's own parser produced it. Nothing here parses a pattern.

- **A relation is read from either side** (`relations.edges`): a hop on
  field `f` holds when the near document's `f` names the far one, or the
  far one's declared converse names the near one. That is `held`, the one
  CTE every view starts from.
- **A pattern is a join**: a node is a row of `nodes` with its label as
  scheme, a hop a `held` row, `WHERE NOT` a `NOT EXISTS` over the shared
  nodes. A shape this does not compile is refused by name (`Refused`).
- **A chain is recursion**: lines by reachability over its spine, with its
  siblings beside them (luria#210), depth by longest path to a root, each step under its deepest parent, and the outline order
  as each step's path of `(depth, code)` keys from its root.
"""

from __future__ import annotations

import json


class Refused(ValueError):
    """A view this compiler cannot write as SQL; the message says what."""


def lit(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def _in(values) -> str:
    return "(" + ", ".join(lit(v) for v in values) + ")"


def _pairs(meta: dict) -> str:
    """Each declared converse, as `pairs(scheme, field, converse, far)`."""
    pairs = sorted({(s, f, r["converse"], far) for s, spec in meta["schemes"].items()
                    for f, r in spec.get("references", {}).items() if r.get("converse")
                    for far in r["schemes"] if far in meta["schemes"]})
    rows = ", ".join(f"({lit(s)}, {lit(f)}, {lit(c)}, {lit(t)})" for s, f, c, t in pairs) or "(NULL, NULL, NULL, NULL)"
    return f"pairs(scheme, field, converse, far) AS (VALUES {rows})"


_HELD = """SELECT DISTINCT * FROM (
  SELECT e.source AS code, e.relation AS f, e.target AS other FROM edges e
   JOIN nodes a ON a.code = e.source JOIN nodes b ON b.code = e.target
  UNION ALL
  SELECT e.target, p.field, e.source FROM edges e
   JOIN nodes a ON a.code = e.target JOIN nodes b ON b.code = e.source
   JOIN pairs p ON p.converse = e.relation AND p.scheme = a.scheme AND p.far = b.scheme)"""


def held_cte(meta: dict) -> str:
    """Every relation read from either side, as `held(code, f, other)`, both ends documents of this record."""
    return f"{_pairs(meta)},\nheld(code, f, other) AS ({_HELD})"


def held_sql(meta: dict) -> str:
    """`held` as one statement, for a view a publication's SQL reads (publication.py)."""
    return f"WITH {_pairs(meta)} {_HELD}"


def _as_read(meta: dict, field: str) -> str:
    """The rows of `vals` for one field as luria reads it: where a document writes no value, the default its
    scheme declares (luria ADR-076, `facts.as_read`). `vals` itself stays what each document wrote. A field
    no scheme gives a default is `vals` as it is."""
    defaults = [(s, p, v) for s, spec in meta["schemes"].items()
                for f, x in {**spec["fields"], **spec["plain"]}.items() if f == field and x["default"] is not None
                for p, v in enumerate(x["default"] if isinstance(x["default"], list) else [x["default"]])]
    written = f"SELECT code, field, position, value FROM vals WHERE field = {lit(field)}"
    if not defaults:
        return f"({written})"
    values = ", ".join(f"({lit(s)}, {p}, {lit(v)})" for s, p, v in defaults)
    return (f"({written} AND value <> '' UNION ALL "
            f"SELECT n.code, {lit(field)}, d.position, d.value FROM nodes n "
            f"JOIN (VALUES {values}) d(scheme, position, value) ON d.scheme = n.scheme "
            f"WHERE n.code NOT IN (SELECT code FROM vals WHERE field = {lit(field)} AND value <> ''))")


def _holds(meta: dict, alias: str, key: str, value: str) -> str:
    if key == "status":
        return f"{alias}.status = {lit(value)}"
    return f"EXISTS (SELECT 1 FROM {_as_read(meta, key)} v WHERE v.code = {alias}.code AND v.value = {lit(value)})"


def _path_sql(meta: dict, path: dict, stem: str, outer: dict[str, str], where: str) -> tuple[list[str], list[str], dict[str, str]]:
    """FROM items and conditions for one path. `outer` maps a variable bound outside this path to its alias."""
    froms, conds, bound = [], [], dict(outer)
    aliases = []
    for i, node in enumerate(path["nodes"]):
        if node["var"] and node["var"] in bound:
            alias = bound[node["var"]]
        else:
            alias = f"{stem}{i}"
            froms.append(f"nodes {alias}")
            if node["label"]:
                conds.append(f"{alias}.scheme = {lit(node['label'])}")
            if node["var"]:
                bound[node["var"]] = alias
        conds += [_holds(meta, alias, k, v) for k, v in node["props"]]
        aliases.append(alias)
    for i, hop in enumerate(path["hops"]):
        if (hop["low"], hop["high"]) != (1, 1):
            raise Refused(f"{where}: a variable-length hop is not compiled yet")
        if "CITES" in hop["fields"]:
            raise Refused(f"{where}: a CITES hop reads citations, which mantle does not load yet")
        near, far = (aliases[i], aliases[i + 1]) if hop["right"] else (aliases[i + 1], aliases[i])
        # A hop is a `held` row joined by equality, not a correlated EXISTS: DuckDB plans the equalities
        # as hash joins, and the EXISTS form took 4 s natively and ran WASM out of memory on `argued_from`.
        h = f"{stem}h{i}"
        froms.append(f"held {h}")
        conds += [f"{h}.code = {near}.code", f"{h}.other = {far}.code", f"{h}.f IN {_in(hop['fields'])}"]
    return froms, conds, bound


def match_sql(meta: dict, pattern: dict, name: str) -> tuple[str, list[str]]:
    """Every match of a pattern, one row per distinct tuple of its named nodes, columns in pattern order.
    The SELECT reads `held`, so it runs inside a WITH that defines it (`held_cte`)."""
    if "refused" in pattern:
        raise Refused(f"pattern `{name}`: {pattern['refused']}")
    froms, conds, bound = _path_sql(meta, pattern["path"], "n", {}, f"pattern `{name}`")
    for k, neg in enumerate(pattern["negations"]):
        nf, nc, _ = _path_sql(meta, neg, f"x{k}_", bound, f"pattern `{name}`")
        inner = f"SELECT 1{' FROM ' + ', '.join(nf) if nf else ''}{' WHERE ' + ' AND '.join(nc) if nc else ''}"
        conds.append(f"NOT EXISTS ({inner})")
    named = list(dict.fromkeys(n["var"] for n in pattern["path"]["nodes"] if n["var"]))
    cols = ", ".join(f"{bound[v]}.code AS {v}" for v in named)
    sql = f"SELECT DISTINCT {cols} FROM {', '.join(froms)}" + (f" WHERE {' AND '.join(conds)}" if conds else "")
    return sql, named


def facet_cte(meta: dict, fields: list[str], name: str = "facet") -> str:
    """`name(code, text)`: each document's values along `fields`, in order, joined by ", " — each field as luria
    reads it (`_as_read`), and status from the document's own status."""
    rows = [f"SELECT code, {i} AS i, 0 AS position, status AS value FROM nodes WHERE status <> ''" if f == "status"
            else f"SELECT code, {i} AS i, position, value FROM {_as_read(meta, f)}" for i, f in enumerate(fields)]
    union = "\n  UNION ALL ".join(rows) or "SELECT NULL AS code, 0 AS i, 0 AS position, NULL AS value WHERE false"
    return f"""{name}_vals AS (
  {union}),
{name}(code, text) AS (SELECT code, string_agg(value, ', ' ORDER BY i, position) FROM {name}_vals GROUP BY code)"""


def _edge_rows(meta: dict, scheme: str, name: str) -> tuple[str, str]:
    """A relation a chain walks, as `(code, parent, via)` SELECTs within `scheme`: a field, or a pattern by
    its two ends with its named inner nodes (`via`, one row per node)."""
    if name in meta["patterns"]:
        sql, named = match_sql(meta, meta["patterns"][name], name)
        first, last, inner = named[0], named[-1], named[1:-1]
        ends = (f"SELECT m.{first} AS code, m.{last} AS parent FROM ({sql}) m "
                f"JOIN nodes a ON a.code = m.{first} JOIN nodes b ON b.code = m.{last} "
                f"WHERE a.scheme = {lit(scheme)} AND b.scheme = {lit(scheme)}")
        via = " UNION ALL ".join(f"SELECT m.{first} AS code, m.{last} AS parent, m.{v} AS via FROM ({sql}) m"
                             for v in inner)
        return ends, via
    ends = (f"SELECT h.code, h.other AS parent FROM held h JOIN nodes a ON a.code = h.code "
            f"JOIN nodes b ON b.code = h.other WHERE h.f = {lit(name)} AND a.scheme = {lit(scheme)} "
            f"AND b.scheme = {lit(scheme)}")
    return ends, ""


def chain_sql(meta: dict, name: str) -> str:
    """One row per member of every line of a chain, in page order:
    `line, common, kind (spine|alongside), depth, code, title, path, facets, under, how, also, through, cycle`.

    The spine alone makes a line. A document on no spine stands alongside in every line it is a sibling of,
    with what it is joined to off any spine; one on another line's spine stands alongside as a guest, so a
    comparison across two lines shows in both and joins neither (`chains._families`, luria#210). A guest does
    not count towards what the line holds in common. `how` is the relations that hold a step to `under`.

    `cycle` marks a step no root reaches: a member of a succession that loops, which luria's lint reports
    (`chains.rows`). Such a step comes after its line's reachable steps, by code. It has no depth that means
    anything (luria's is however many relaxation passes it ran, this one is bounded by the line's size), so
    the layout writes it flat and says it is in a loop."""
    chain = meta["chains"][name]
    scheme = chain["scheme"]
    spine, vias = [], []
    for k, rel in enumerate(chain["relation"]):
        ends, via = _edge_rows(meta, scheme, rel)
        spine.append(f"SELECT code, parent, {lit(rel)} AS f, {k} AS k FROM ({ends})")
        if via:
            vias.append(via)
    cross = (f"SELECT code, parent AS other FROM ({_edge_rows(meta, scheme, chain['sibling'])[0]})"
             if chain["sibling"] else "SELECT NULL AS code, NULL AS other WHERE false")
    through = " UNION ALL ".join(vias) if vias else "SELECT NULL AS code, NULL AS parent, NULL AS via WHERE false"
    invariant = chain["invariant"]
    common = (f"""common AS (
  SELECT c.line, v.value FROM comp c JOIN {_as_read(meta, invariant)} v ON v.code = c.code WHERE NOT c.guest
  GROUP BY c.line, v.value
  HAVING count(DISTINCT c.code) = (SELECT count(*) FROM comp c2 WHERE c2.line = c.line AND NOT c2.guest)),
commons AS (SELECT line, list(value ORDER BY value) AS common FROM common GROUP BY line),"""
              if invariant else "commons AS (SELECT NULL AS line, []::VARCHAR[] AS common WHERE false),")
    return f"""WITH RECURSIVE
{held_cte(meta)},
{facet_cte(meta, chain["facet_by"])},
sp AS (SELECT DISTINCT * FROM ({' UNION ALL '.join(spine)})),
cr AS ({cross}),
via AS ({through}),
onspine AS (SELECT code FROM sp UNION SELECT parent FROM sp),
side(a, b) AS (SELECT code, other FROM cr UNION SELECT other, code FROM cr),
nb(a, b) AS (SELECT code, parent FROM sp UNION SELECT parent, code FROM sp
  UNION SELECT a, b FROM side WHERE a NOT IN (SELECT code FROM onspine) AND b NOT IN (SELECT code FROM onspine)),
lab(code, l) AS (SELECT code, code FROM (SELECT code FROM onspine UNION SELECT a FROM side)
  UNION SELECT n.b, min(w.l) FROM lab w JOIN nb n ON n.a = w.code GROUP BY n.b),
grp AS (SELECT code, min(l) AS g, code IN (SELECT code FROM onspine) AS spine FROM lab GROUP BY code),
joined AS (SELECT DISTINCT a.code, a.g, a.spine, b.g AS line FROM side s JOIN grp a ON a.code = s.a
           JOIN grp b ON b.code = s.b WHERE b.spine AND a.g <> b.g),
comp AS (
  SELECT code, g AS line, false AS guest FROM grp WHERE spine
  UNION SELECT m.code, j.line, false FROM joined j JOIN grp m USING (g) WHERE NOT j.spine
  UNION SELECT code, g, false FROM grp WHERE NOT spine AND g NOT IN (SELECT g FROM joined WHERE NOT spine)
  UNION SELECT code, line, true FROM joined WHERE spine),
size AS (SELECT g, count(*) AS n FROM grp WHERE spine GROUP BY g),
up(code, anc, d, n) AS (
  SELECT c.code, c.code, 0, z.n FROM grp c JOIN size z USING (g) WHERE c.spine
  UNION SELECT u.code, s.parent, u.d + 1, u.n FROM up u JOIN sp s ON s.code = u.anc WHERE u.d < u.n),
depth AS (SELECT code, max(d) AS depth FROM up GROUP BY code),
parents AS (
  SELECT s.code, s.parent, d.depth AS pd, list(s.f ORDER BY s.k) AS fields,
         row_number() OVER (PARTITION BY s.code ORDER BY d.depth DESC, s.parent) AS r
  FROM (SELECT DISTINCT code, parent, f, k FROM sp) s JOIN depth d ON d.code = s.parent
  GROUP BY s.code, s.parent, d.depth),
under AS (SELECT code, parent, fields FROM parents WHERE r = 1),
also AS (SELECT code, list({{'parent': parent, 'fields': fields}} ORDER BY parent) AS also
         FROM parents WHERE r > 1 GROUP BY code),
went AS (SELECT u.code, list(DISTINCT v.via ORDER BY v.via) AS through
         FROM under u JOIN via v ON v.code = u.code AND v.parent = u.parent GROUP BY u.code),
ord(code, key) AS (
  SELECT c.code, [lpad(d.depth::VARCHAR, 6, '0') || c.code] FROM grp c JOIN depth d USING (code)
   WHERE c.code NOT IN (SELECT code FROM under)
  UNION ALL
  SELECT u.code, list_append(o.key, lpad(d.depth::VARCHAR, 6, '0') || u.code)
    FROM ord o JOIN under u ON u.parent = o.code JOIN depth d ON d.code = u.code),
{common}
placed AS (SELECT c.*, g.spine AND NOT c.guest AS step, CASE WHEN step THEN c.code END AS at
           FROM comp c JOIN grp g USING (code)),
steps AS (
  SELECT c.line, coalesce(m.common, []::VARCHAR[]) AS common,
         CASE WHEN c.step THEN 'spine' ELSE 'alongside' END AS kind,
         coalesce(d.depth, 0) AS depth, c.code, n.title, n.path, coalesce(f.text, '') AS facets, u.parent AS under,
         coalesce(u.fields, []::VARCHAR[]) AS how,
         coalesce(a.also, []) AS also, coalesce(w.through, []::VARCHAR[]) AS through, o.key,
         c.step AND o.key IS NULL AS cycle
  FROM placed c JOIN nodes n USING (code) LEFT JOIN depth d ON d.code = c.at
  LEFT JOIN ord o ON o.code = c.at LEFT JOIN under u ON u.code = c.at LEFT JOIN also a ON a.code = c.at
  LEFT JOIN went w ON w.code = c.at LEFT JOIN facet f ON f.code = c.code LEFT JOIN commons m ON m.line = c.line)
SELECT line, common, kind, depth, code, title, path, facets, under, how, also, through, cycle FROM steps
ORDER BY line, kind DESC, key IS NULL, key, code"""


def outline_sql(meta: dict, names: list[str]) -> tuple[str, list[str]]:
    """A pattern page's outline: every distinct prefix of every match, merged by position across `names`,
    in reading order (`views.Context.outline`), and one count query per pattern."""
    facet_by = next((meta["patterns"][n]["facet_by"] for n in names), ["status"])
    matches, prefixes, counts = [], [], []
    for k, name in enumerate(names):
        sql, named = match_sql(meta, meta["patterns"][name], name)
        matches.append(f"m{k} AS ({sql})")
        prefixes += [f"SELECT [{', '.join(named[:j])}] AS key FROM m{k}" for j in range(1, len(named) + 1)]
        counts.append(f"WITH RECURSIVE {held_cte(meta)}, m AS ({sql}) SELECT count(*) AS n FROM m")
    sql = f"""WITH RECURSIVE
{held_cte(meta)},
{facet_cte(meta, facet_by)},
{', '.join(matches)},
pre AS (SELECT DISTINCT key FROM ({' UNION ALL '.join(prefixes)}))
SELECT len(p.key) - 1 AS depth, n.code, n.title, n.path, coalesce(f.text, '') AS facets
FROM pre p JOIN nodes n ON n.code = p.key[-1] LEFT JOIN facet f ON f.code = n.code
ORDER BY p.key"""
    return sql, counts


def spine_prose(meta: dict, relations: list[str]) -> str:
    """`chains._spine`: the spine relations named in prose, a pattern with its match."""
    pats = meta["patterns"]
    fields = [f"`{f}` (`{pats[f]['match']}`)" if f in pats else f"`{f}:`" for f in relations]
    return " and ".join(fields) if len(fields) < 3 else ", ".join(fields[:-1]) + f" and {fields[-1]}"


def relation_word(meta: dict, scheme: str, name: str) -> str:
    """`chains._relation_word`: a reference's label, lowercased first, else the name with spaces."""
    label = meta["schemes"][scheme].get("references", {}).get(name, {}).get("label", "").strip()
    return label[0].lower() + label[1:] if label else name.replace("_", " ")


def chain_view(meta: dict, name: str) -> dict:
    """One chain as a view: what the layout needs, and the SQL. The page's route and a committed file share it."""
    chain = meta["chains"][name]
    return {"kind": "chain", "name": name, "title": chain["title"], "blurb": chain["blurb"],
            "output": chain["output"], "scheme": chain["scheme"], "invariant": chain["invariant"],
            "relation": chain["relation"], "spine": spine_prose(meta, chain["relation"]),
            "words": {r: relation_word(meta, chain["scheme"], r) for r in chain["relation"]},
            "sql": chain_sql(meta, name)}


def outline_view(meta: dict, names: list[str], output: str) -> dict:
    """Patterns merged by position into one outline page, titled by the first that has a title."""
    pats = meta["patterns"]
    first = next((pats[n] for n in names if pats[n]["title"]), pats[names[0]])
    sql, counts = outline_sql(meta, names)
    return {"kind": "outline", "name": names[0], "title": first["title"],
            "blurb": next((pats[n]["blurb"] for n in names if pats[n]["blurb"]), ""), "output": output,
            "patterns": [{"name": n, "match": pats[n]["match"]} for n in names], "sql": sql, "counts": counts}


def views(meta: dict) -> list[dict]:
    """Every chain and every pattern page luria declares, as a manifest entry."""
    out = [chain_view(meta, name) for name in meta["chains"]]
    pages: dict[str, list[str]] = {}
    for name, p in meta["patterns"].items():
        if p["output"] and p["layout"] == "outline":
            pages.setdefault(p["output"], []).append(name)
    out += [outline_view(meta, names, output) for output, names in pages.items()]
    return out


if __name__ == "__main__":
    import sys
    print(json.dumps(views(json.loads(open(sys.argv[1]).read())), indent=1))
