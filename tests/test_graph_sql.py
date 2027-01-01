# tests/test_graph_sql.py
"""graph_sql.py's SQL, run in DuckDB over a record small enough to read: what each step of a chain and a
pattern means, on cases chosen to separate the readings (luria's own pages are the check at scale)."""

import duckdb
import pytest

from mantle import graph_sql

REF = lambda label, converse, *schemes: {"label": label, "converse": converse, "schemes": list(schemes)}
META = {
    "schemes": {
        "P": {"fields": {"status": {"default": None}}, "plain": {"tags": {"default": None}},
              "references": {"extends": REF("Carries further", "extended_by", "P"),
                             "extended_by": REF("", "extends", "P"),
                             "rival": REF("", "rival", "P")}},
        "A": {"fields": {"form": {"default": "plain"}}, "plain": {},
              "references": {"concludes": REF("", "", "P"), "rests_on": REF("", "", "P")}},
    },
    "chains": {
        "line": {"scheme": "P", "relation": ["extends"], "sibling": "rival", "invariant": "tags",
                 "facet_by": ["status"], "title": "Lines", "blurb": "", "output": "docs/lines.md"},
        "drawn": {"scheme": "P", "relation": ["extends", "drawn_from"], "sibling": "", "invariant": "",
                  "facet_by": ["status"], "title": "Drawn", "blurb": "", "output": "docs/drawn.md"},
    },
    "patterns": {
        "drawn_from": {"match": "(c:P)<-[:concludes]-(g:A)-[:rests_on]->(p:P) WHERE NOT (g {status: 'No'})",
                       "output": "", "title": "", "blurb": "", "layout": "outline", "facet_by": ["status"],
                       "path": {"nodes": [{"var": "c", "label": "P", "props": [], "bound": False},
                                          {"var": "g", "label": "A", "props": [], "bound": False},
                                          {"var": "p", "label": "P", "props": [], "bound": False}],
                                "hops": [{"fields": ["concludes"], "right": False, "low": 1, "high": 1},
                                         {"fields": ["rests_on"], "right": True, "low": 1, "high": 1}]},
                       "negations": [{"nodes": [{"var": "g", "label": "A", "props": [["status", "No"]],
                                                 "bound": True}], "hops": []}]},
    },
}
NODES = [("P-1", "P", "One", "Active"), ("P-2", "P", "Two", "Active"), ("P-3", "P", "Three", "Proposed"),
         ("P-4", "P", "Four", "Active"), ("P-5", "P", "Five", "Active"), ("P-6", "P", "Six", "Active"),
         ("P-7", "P", "Seven", "Active"), ("P-8", "P", "Eight", "Active"),
         ("A-1", "A", "Arg one", "Yes"), ("A-2", "A", "Arg two", "No")]
EDGES = [
    ("P-2", "extends", "P-1"),        # stated on the later step
    ("P-1", "extended_by", "P-3"),    # stated only on the earlier one: P-3 extends P-1 all the same
    ("P-4", "extends", "P-2"), ("P-4", "extends", "P-3"),  # two parents, both at depth 1
    ("P-5", "rival", "P-3"),          # joins the line only as a rival
    ("P-6", "extends", "P-7"), ("P-7", "extends", "P-6"),  # a cycle: no root reaches either
    ("A-1", "concludes", "P-8"), ("A-1", "rests_on", "P-1"),  # P-8 drawn from P-1 through A-1
    ("A-2", "concludes", "P-8"), ("A-2", "rests_on", "P-2"),  # ... and not through A-2, which is refused
]
VALS = [("P-1", "tags", 0, "x"), ("P-2", "tags", 0, "x"), ("P-3", "tags", 0, "x"), ("P-3", "tags", 1, "y"),
        ("P-4", "tags", 0, "x"), ("P-5", "tags", 0, "x"), ("P-5", "tags", 1, "y")]


@pytest.fixture
def con():
    c = duckdb.connect()
    c.execute("CREATE TABLE nodes (code VARCHAR, scheme VARCHAR, title VARCHAR, status VARCHAR, path VARCHAR)")
    c.executemany("INSERT INTO nodes VALUES (?, ?, ?, ?, ?)", [(*n, f"r/{n[0]}.md") for n in NODES])
    c.execute("CREATE TABLE edges AS SELECT * FROM (VALUES ('', '', '')) t(source, relation, target) WHERE false")
    c.executemany("INSERT INTO edges VALUES (?, ?, ?)", EDGES)
    c.execute("CREATE TABLE vals (code VARCHAR, field VARCHAR, position INT, value VARCHAR)")
    c.executemany("INSERT INTO vals VALUES (?, ?, ?, ?)", VALS)
    return c


def rows(con, sql):
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def test_a_relation_holds_when_only_its_converse_is_written(con):
    held = con.execute(f"WITH {graph_sql.held_cte(META)} SELECT code, other FROM held WHERE f = 'extends' "
                       "ORDER BY 1, 2").fetchall()
    assert ("P-3", "P-1") in held and ("P-2", "P-1") in held


def test_a_chain_nests_each_step_under_its_deepest_parent_and_names_the_rest(con):
    got = [r for r in rows(con, graph_sql.chain_sql(META, "line")) if r["line"] == "P-1"]
    assert [(r["code"], r["depth"], r["kind"]) for r in got] == [
        ("P-1", 0, "spine"), ("P-2", 1, "spine"), ("P-4", 2, "spine"), ("P-3", 1, "spine"), ("P-5", 0, "alongside")]
    four = next(r for r in got if r["code"] == "P-4")
    assert four["under"] == "P-2" and four["also"] == [{"parent": "P-3", "fields": ["extends"]}]


def test_a_line_is_grouped_by_what_every_member_holds(con):
    got = {r["line"]: r["common"] for r in rows(con, graph_sql.chain_sql(META, "line"))}
    assert got["P-1"] == ["x"]  # y is held by P-3 and P-5 only
    assert got["P-6"] == []


def lines(con):
    """Each line's steps and what stands alongside it, in page order."""
    out = {}
    for r in rows(con, graph_sql.chain_sql(META, "line")):
        out.setdefault(r["line"], ([], []))[r["kind"] == "alongside"].append(r["code"])
    return out


def test_a_rival_from_another_line_shows_in_both_and_joins_neither(con):
    """luria#210: one comparison across two lines used to make them one, under the wrong root."""
    con.executemany("INSERT INTO nodes VALUES (?, 'P', ?, 'Active', '')", [("P-10", "Ten"), ("P-11", "Eleven")])
    con.executemany("INSERT INTO edges VALUES (?, ?, ?)", [("P-11", "extends", "P-10"), ("P-11", "rival", "P-4")])
    con.executemany("INSERT INTO vals VALUES (?, 'tags', 0, 'z')", [("P-10",), ("P-11",)])
    got = lines(con)
    assert got["P-1"] == (["P-1", "P-2", "P-4", "P-3"], ["P-11", "P-5"])
    assert got["P-10"] == (["P-10", "P-11"], ["P-4"])
    found = rows(con, graph_sql.chain_sql(META, "line"))
    assert {r["line"]: r["common"] for r in found if r["line"] != "P-6"} == {"P-1": ["x"], "P-10": ["z"]}
    guest = next(r for r in found if r["line"] == "P-10" and r["code"] == "P-4")
    assert (guest["depth"], guest["under"], list(guest["also"]), guest["cycle"]) == (0, None, [], False)


def test_a_rival_on_no_line_brings_what_it_is_joined_to(con):
    con.executemany("INSERT INTO nodes VALUES (?, 'P', ?, 'Active', '')",
                    [("P-10", "Ten"), ("P-11", "Eleven"), ("P-12", "Twelve")])
    con.executemany("INSERT INTO edges VALUES (?, 'rival', ?)", [("P-10", "P-5"), ("P-5", "P-6"), ("P-11", "P-12")])
    got = lines(con)
    assert got["P-1"][1] == got["P-6"][1] == ["P-10", "P-5"]
    assert got["P-11"] == ([], ["P-11", "P-12"])


def test_a_step_says_which_relations_hold_it(con):
    con.execute("INSERT INTO edges VALUES ('P-8', 'extends', 'P-1')")
    got = {r["code"]: r["how"] for r in rows(con, graph_sql.chain_sql(META, "drawn"))}
    assert got["P-8"] == ["extends", "drawn_from"] and got["P-2"] == ["extends"] and got["P-1"] == []


def test_a_cycle_is_flagged_not_dropped(con):
    got = [r for r in rows(con, graph_sql.chain_sql(META, "line")) if r["line"] == "P-6"]
    assert [r["code"] for r in got] == ["P-6", "P-7"] and all(r["cycle"] for r in got)


def test_a_pattern_is_a_join_and_where_not_excludes(con):
    sql, named = graph_sql.match_sql(META, META["patterns"]["drawn_from"], "drawn_from")
    assert named == ["c", "g", "p"]
    assert con.execute(f"WITH {graph_sql.held_cte(META)} {sql}").fetchall() == [("P-8", "A-1", "P-1")]


def test_a_chain_walks_a_pattern_and_says_what_a_step_went_through(con):
    got = {r["code"]: r for r in rows(con, graph_sql.chain_sql(META, "drawn"))}
    assert got["P-8"]["under"] == "P-1" and got["P-8"]["through"] == ["A-1"]


def test_an_outline_merges_prefixes_in_reading_order(con):
    meta = {**META, "patterns": {**META["patterns"], "drawn_from": {**META["patterns"]["drawn_from"],
                                                                     "output": "docs/d.md"}}}
    sql, counts = graph_sql.outline_sql(meta, ["drawn_from"])
    assert [(d, c) for d, c, *_ in con.execute(sql).fetchall()] == [(0, "P-8"), (1, "A-1"), (2, "P-1")]
    assert con.execute(counts[0]).fetchone()[0] == 1


def test_a_default_fills_a_facet_the_document_does_not_write(con):
    sql = f"WITH {graph_sql.facet_cte(META, ['status', 'form'])} SELECT code, text FROM facet WHERE code = 'A-1'"
    assert con.execute(sql).fetchall() == [("A-1", "Yes, plain")]


def matched(con, *nodes, negations=()):
    """The codes one pattern of a single node matches, each node given as (label, props)."""
    node = lambda label, props: {"var": "a", "label": label, "props": props, "bound": False}
    pattern = {"path": {"nodes": [node(*nodes)], "hops": []},
               "negations": [{"nodes": [node(*n)], "hops": []} for n in negations]}
    sql, _ = graph_sql.match_sql(META, pattern, "p")
    return [c for (c,) in con.execute(f"WITH {graph_sql.held_cte(META)} {sql} ORDER BY 1").fetchall()]


def test_a_property_holds_by_default_where_the_document_writes_none(con):
    """A-1 leaves `form` out, so it is read as `plain` (dmarx/luria#410); A-2 writes another value, and a
    scheme that declares no such field has no default of it."""
    con.execute("INSERT INTO vals VALUES ('A-2', 'form', 0, 'ornate')")
    assert matched(con, "A", [["form", "plain"]]) == ["A-1"]
    assert matched(con, "A", [["form", "ornate"]]) == ["A-2"]
    assert matched(con, "", [["form", "plain"]]) == ["A-1"]
    assert matched(con, "P", [["form", "plain"]]) == []


def test_a_default_is_read_inside_where_not(con):
    con.execute("INSERT INTO vals VALUES ('A-2', 'form', 0, 'ornate')")
    assert matched(con, "A", [], negations=[("A", [["form", "plain"]])]) == ["A-2"]


def test_an_empty_value_is_an_absent_one(con):
    """luria reads `form:` with nothing after it as the field left out (`contract.values_of`)."""
    con.execute("INSERT INTO vals VALUES ('A-1', 'form', 0, '')")
    assert matched(con, "A", [["form", "plain"]]) == ["A-1", "A-2"]


def test_a_line_shares_a_default_its_members_leave_out(con):
    """P-6 and P-7 write no `tags`; read by default as `x`, the line holds it in common."""
    schemes = {**META["schemes"], "P": {**META["schemes"]["P"], "plain": {"tags": {"default": ["x", "z"]}}}}
    got = {r["line"]: r["common"] for r in rows(con, graph_sql.chain_sql({**META, "schemes": schemes}, "line"))}
    assert got["P-6"] == ["x", "z"] and got["P-1"] == ["x"]


def test_what_is_not_compiled_is_refused_by_name():
    pattern = {**META["patterns"]["drawn_from"], "negations": []}
    pattern["path"] = {**pattern["path"], "hops": [{**pattern["path"]["hops"][0], "high": None},
                                                    pattern["path"]["hops"][1]]}
    with pytest.raises(graph_sql.Refused, match="variable-length"):
        graph_sql.match_sql(META, pattern, "p")
    with pytest.raises(graph_sql.Refused, match="label alternation"):
        graph_sql.match_sql(META, {"refused": "a label alternation is not carried yet"}, "q")
