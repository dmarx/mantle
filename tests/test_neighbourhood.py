# tests/test_neighbourhood.py
"""views.yaml's `graph`: how a document's page draws the document among what it is linked to."""

import duckdb
import pyarrow.parquet as pq
import pytest

from mantle.neighbourhood import DEFAULTS, field_names, resolve_cited, resolve_neighbourhood, write_marks

RECORD = {"schemes": {
    "CLAIM": {"fields": {"status": {}}, "plain": {"weight": {}}, "references": {"rests_on": {}, "line": {}}},
    "LINE": {"fields": {"status": {}}, "plain": {}, "references": {}},
}}
COLOURED = {"CLAIM": {"status": {"as": "pill", "values": {"Active": {"color": "green"}}}}, "LINE": {}}


def resolve(display=None, **config):
    return resolve_neighbourhood(config, RECORD, {"CLAIM": {"summary"}}, display or {})


def test_every_scheme_has_a_graph_with_the_defaults_and_false_draws_none() -> None:
    assert resolve() == {"CLAIM": DEFAULTS, "LINE": DEFAULTS}
    assert resolve(graph=False) == {}
    assert resolve(graph=None) == {}


def test_a_scheme_gives_the_keys_that_differ_or_none() -> None:
    out = resolve(graph={"max_nodes": 20}, schemes={"LINE": {"graph": {"height": 400}}, "CLAIM": {"columns": []}})
    assert out["CLAIM"] == {**DEFAULTS, "max_nodes": 20}
    assert out["LINE"] == {**DEFAULTS, "max_nodes": 20, "height": 400}
    assert set(resolve(schemes={"LINE": {"graph": False}})) == {"CLAIM"}
    assert set(resolve(graph=False, schemes={"LINE": {"graph": True}})) == {"LINE"}


def test_bindings_name_a_field_of_any_scheme_and_a_palette_by_name() -> None:
    out = resolve(palettes={"calm": ["#111", "#222"]},
                  graph={"label_by": "title", "hover_by": "summary", "color_by": "scheme", "palette": "calm", "size_by": "links"})
    assert out["LINE"]["palette"] == ["#111", "#222"]
    assert resolve(graph={"color_by": "scheme", "colors": {"LINE": "#333"}})["CLAIM"]["colors"] == {"LINE": "#333"}
    assert resolve(COLOURED, graph={"color_by": "status"})["LINE"]["color_by"] == "status"


@pytest.mark.parametrize("graph, says", [
    (["title"], "is a mapping of settings"),
    ({"labelBy": "title"}, "`labelBy` is not a graph setting .*label_by"),
    ({"wheel": "scroll"}, "wheel is what scrolling over the graph does, zoom or page"),
    ({"tools": "expand"}, r"tools is a list \(expand, "),
    ({"tools": ["lasso"]}, r"tools: `lasso` is not a tool \(expand, collapse, "),
    ({"tools": ["undo"]}, "`undo` needs a tool to undo"),
    ({"tools": ["expand", {"expand": {}}]}, "tools names `expand` twice"),
    ({"tools": [{"deep-expand": 2}]}, "a tool is its name, or its name and parameters"),
    ({"tools": [{"deep-expand": {"depth": 2}}]}, r"tools.deep-expand: `depth` is not a parameter \(spiderMode, "),
    ({"tools": [{"collapse": {"depth": 2}}]}, r"tools.collapse: `depth` is not a parameter \(it has none\)"),
    ({"max_nodes": -1}, "max_nodes is a whole number, 1 or more, or 0 for no cutoff"),
    ({"max_nodes": False}, "max_nodes is a whole number"),
    ({"min_nodes": 0}, "min_nodes is a whole number, 1 or more, not 0"),
    ({"max_nodes": True}, "max_nodes is a whole number"),
    ({"max_nodes": 3, "min_nodes": 4}, r"min_nodes \(4\) is more than max_nodes \(3\)"),
    ({"color_by": "mood"}, "color_by names `mood`, a field no document has"),
    ({"label_by": None}, "label_by names a field"),
    ({"hover_by": "{title} ({mood})"}, "hover_by names `{mood}`, a field no document has"),
    ({"hover_by": "{}"}, "hover_by is a field, or a format naming some in braces"),
    ({"label_by": "links"}, "label_by names `links`"),
    ({"size_by": "title"}, "size_by names `title`, which holds no number"),
    ({"color_by": "status"}, "`color_by: status` has no colours"),
    ({"palette": ["#111"]}, "`palette` needs a `color_by`"),
    ({"colors": {"CLAIM": "#111"}}, "`colors` needs a `color_by`"),
    ({"color_by": "scheme", "colors": {"CLAM": "#111"}}, "`CLAM` is not a scheme"),
    ({"color_by": "scheme", "colors": ["#111"]}, "colors maps a value to a colour"),
    ({"color_by": "scheme", "palette": "loud"}, "names palette `loud`"),
    ({"hide_relations": ["likes"]}, "`likes` is not a relation .*line, rests_on"),
    ({"hide_relations": "line"}, "is a list of relations"),
    ({"controls": ["zoom"]}, "`zoom` is not a control .*label_length"),
    ({"controls": "label_length"}, "controls is a list"),
    ({"controls": ["node_size", "node_size"]}, "names `node_size` twice"),
    ({"shape_by": "tags"}, "shape_by is a list of the fields"),
    ({"shape_by": ["mood"]}, "shape_by names `mood`, a field no document has"),
    ({"shape_by": ["status", "status"]}, "shape_by names `status` twice"),
    ({"shape_by": ["title"]}, "names `title`, which no two documents share"),
    ({"legend": "scheme"}, "legend is a mapping of settings"),
    ({"legend": {"field": []}}, "`field` is not a legend setting"),
    ({"legend": {"fields": "scheme"}}, "legend.fields is a list"),
    ({"legend": {"fields": ["mood"]}}, "legend.fields names `mood`, a field no document has"),
    ({"legend": {"labels": {"status": "S"}}, "shape_by": ["summary"]}, r"legend.labels names `status`, which the graph shows by neither .*summary"),
    ({"legend": {"labels": {"scheme": 3}}}, "legend.labels maps a field"),
    ({"legend": {"names": {"scheme": "Kind"}}}, "legend.names maps a field to names"),
    ({"legend": {"names": {"scheme": {"CLAM": "Clams"}}}, "shape_by": ["scheme"]}, "`CLAM` is not a scheme"),
    ({"legend": {"self": True}}, "legend.self is what to call"),
    ({"sizes": [9, 4]}, "sizes is the smallest and largest"),
])
def test_a_setting_that_means_nothing_is_refused_by_name(graph, says) -> None:
    with pytest.raises(ValueError, match=f"graph.*{says}"):
        resolve(graph=graph)


def test_controls_are_none_by_default_and_a_scheme_may_give_its_own() -> None:
    out = resolve(graph={"controls": ["label_length", "edge_curvature"]}, schemes={"LINE": {"graph": {"controls": []}}})
    assert out["CLAIM"]["controls"] == ["label_length", "edge_curvature"]
    assert out["LINE"]["controls"] == []
    assert DEFAULTS["controls"] == []


def test_tools_are_none_by_default_and_go_to_the_viewer_in_order_with_their_parameters() -> None:
    assert resolve()["CLAIM"]["tools"] == []
    asked = resolve(graph={"tools": ["expand", {"deep-expand": {"spiderDepth": 2}}, "undo"]})
    assert asked["CLAIM"]["tools"] == [{"key": "expand", "params": {}}, {"key": "deep-expand", "params": {"spiderDepth": 2}}, {"key": "undo", "params": {}}]


def test_a_relation_only_the_edges_carry_can_be_hidden() -> None:
    """A vocabulary read off a scheme links its documents with no reference declared (nucleation's `works`)."""
    graph = {"hide_relations": ["works"]}
    assert resolve_neighbourhood({"graph": graph}, RECORD, {}, {}, {"works"})["CLAIM"]["hide_relations"] == ["works"]
    with pytest.raises(ValueError, match="`works` is not a relation"):
        resolve(graph=graph)


def test_a_schemes_own_mistake_names_the_scheme() -> None:
    with pytest.raises(ValueError, match=r"schemes\.LINE\.graph\.height"):
        resolve(schemes={"LINE": {"graph": {"height": "tall"}}})


@pytest.fixture
def con():
    con = duckdb.connect()
    con.execute("CREATE TABLE docs (code TEXT, scheme TEXT, number INT, title TEXT, status TEXT, date TEXT, path TEXT, frontmatter TEXT, body TEXT)")
    con.execute("""INSERT INTO docs VALUES
        ('CLAIM-1', 'CLAIM', 1, 'One', 'Active', NULL, '', '{"weight": 2.5, "tags": ["a", "b"]}', ''),
        ('CLAIM-2', 'CLAIM', 2, 'Two', NULL, NULL, '', '{}', ''),
        ('LINE-1', 'LINE', 1, 'Line', 'Active', NULL, '', '{}', '')""")
    con.execute("CREATE TABLE edges (source TEXT, relation TEXT, target TEXT)")
    con.execute("""INSERT INTO edges VALUES ('CLAIM-1', 'rests_on', 'CLAIM-2'), ('CLAIM-2', 'extends', 'CLAIM-1'),
        ('CLAIM-1', 'line', 'LINE-1'), ('LINE-1', 'self', 'LINE-1')""")
    return con


def test_the_default_bindings_need_no_file(con, tmp_path) -> None:
    assert write_marks(con, {"CLAIM": DEFAULTS}, tmp_path) is False
    assert not list(tmp_path.iterdir())


def test_the_file_holds_what_any_scheme_binds_and_counts_linked_documents_once(con, tmp_path) -> None:
    graphs = {"CLAIM": {**DEFAULTS, "size_by": "weight"}, "LINE": {**DEFAULTS, "size_by": "links", "color_by": "tags"}}
    assert write_marks(con, graphs, tmp_path) is True
    assert pq.read_table(tmp_path / "graph.marks.parquet").to_pylist() == [
        {"code": "CLAIM-1", "scheme": "CLAIM", "links": 2, "tags": "a", "weight": "2.5"},
        {"code": "CLAIM-2", "scheme": "CLAIM", "links": 1, "tags": None, "weight": None},
        {"code": "LINE-1", "scheme": "LINE", "links": 1, "tags": None, "weight": None}]


def test_a_size_with_no_number_in_it_is_refused(con, tmp_path) -> None:
    with pytest.raises(ValueError, match="size_by: status.*no document's `status` is one"):
        write_marks(con, {"CLAIM": {**DEFAULTS, "size_by": "status"}}, tmp_path)


def test_shape_by_is_no_field_by_default_and_a_scheme_may_give_its_own() -> None:
    out = resolve(graph={"shape_by": ["status", "summary"]}, schemes={"LINE": {"graph": {"shape_by": []}}})
    assert DEFAULTS["shape_by"] == []
    assert (out["CLAIM"]["shape_by"], out["LINE"]["shape_by"]) == (["status", "summary"], [])


def test_shape_by_keeps_every_value_beside_the_one_a_binding_reads(con, tmp_path) -> None:
    graphs = {"CLAIM": {**DEFAULTS, "shape_by": ["tags", "status"]}, "LINE": {**DEFAULTS, "color_by": "tags"}}
    assert write_marks(con, graphs, tmp_path) is True
    rows = pq.read_table(tmp_path / "graph.marks.parquet").to_pylist()
    assert [(r["tags"], r["shape.tags"], r["shape.status"]) for r in rows] == [
        ("a", ["a", "b"], ["Active"]), (None, [], []), (None, [], ["Active"])]


def test_the_page_is_told_what_the_record_calls_the_fields_and_their_values() -> None:
    record = {"schemes": {
        "CLAIM": {"title": "Claims", "fields": {"tags": {"label": "Topics", "values": [
            {"value": "ethics", "label": "Ethics"}, {"value": "law", "label": "law"}]}}, "plain": {}},
        "ADR": {"title": "Decisions", "fields": {"tags": {"label": "Decision tags", "values": [
            {"value": "ethics", "label": "Another"}, {"value": "schema", "label": "Schema"}]}}, "plain": {"mood": {}}},
    }}
    graphs = {"CLAIM": {**DEFAULTS, "shape_by": ["tags", "scheme"]}, "ADR": {**DEFAULTS, "shape_by": ["mood"]}}
    assert field_names(record, graphs) == {
        "tags": {"label": "Tags", "names": {"ethics": "Ethics", "schema": "Schema"}},
        "scheme": {"label": "Scheme", "names": {"CLAIM": "Claims", "ADR": "Decisions"}},
        "mood": {"label": "Mood", "names": {}}}
    assert field_names(record, {"CLAIM": DEFAULTS}) == {}
    assert set(field_names(record, {"CLAIM": {**DEFAULTS, "color_by": "scheme"}})) == {"scheme"}


def test_a_legend_is_there_until_turned_off_and_a_setting_of_it_leaves_the_rest() -> None:
    assert resolve(graph={"legend": True})["CLAIM"]["legend"] == DEFAULTS["legend"]
    assert resolve(graph={"legend": False})["CLAIM"]["legend"] is None
    out = resolve(graph={"shape_by": ["scheme", "status"], "legend": {"fields": ["scheme"], "names": {"scheme": {"LINE": "Threads"}}}},
                  schemes={"LINE": {"graph": {"shape_by": []}}})
    assert out["CLAIM"]["legend"] == {**DEFAULTS["legend"], "fields": ["scheme"], "names": {"scheme": {"LINE": "Threads"}}}
    assert out["LINE"]["legend"] == out["CLAIM"]["legend"]  # inherited, though this scheme no longer shows the field


def test_a_cutoff_of_0_is_none_and_no_smaller_than_min_nodes():
    out = resolve(graph={"max_nodes": 0, "min_nodes": 4}, schemes={"LINE": {"graph": {"max_nodes": 8}}})
    assert (out["CLAIM"]["max_nodes"], out["LINE"]["max_nodes"]) == (0, 8)


def test_the_hover_is_a_field_a_format_filled_at_the_build_or_nothing(tmp_path) -> None:
    con = duckdb.connect()
    con.execute("""CREATE TABLE docs AS SELECT * FROM (VALUES
        ('CLAIM-1', 'CLAIM', 1, 'One', 'Active', '2026-01-01', '{"summary": ["a", "[b](x.md)"]}', 'text'),
        ('LINE-1', 'LINE', 1, 'Two', NULL, NULL, '{}', 'text')) t(code, scheme, number, title, status, date, frontmatter, body)""")
    con.execute("CREATE TABLE edges AS SELECT 'CLAIM-1' AS source, 'line' AS relation, 'LINE-1' AS target")
    asked = "{title} ({status}): {summary}"
    graphs = resolve(graph={"hover_by": asked}, schemes={"LINE": {"graph": {"hover_by": None}}})
    assert (graphs["CLAIM"]["hover_by"], graphs["LINE"]["hover_by"]) == (asked, None)
    assert write_marks(con, graphs, tmp_path)
    rows = {r["code"]: r for r in pq.read_table(tmp_path / "graph.marks.parquet").to_pylist()}
    assert rows["CLAIM-1"]["hover." + asked] == "One (Active): a, b"
    assert "summary" not in rows["CLAIM-1"]
    # No hover needs nothing the page doesn't have.
    assert not write_marks(con, resolve(graph={"hover_by": None}), tmp_path)


def cited(**config):
    return resolve_cited(config, RECORD, {"CLAIM": {"summary"}}, {})


def test_a_chapter_or_a_page_has_a_graph_only_when_it_asks() -> None:
    assert cited(manuscripts={"dir": "m"}, pages={"account": {"root": "SEC-1"}}) == {"manuscripts": None, "pages": {}}
    assert cited() == {"manuscripts": None, "pages": {}}
    assert cited(manuscripts={"dir": "m", "graph": True})["manuscripts"] == DEFAULTS


def test_what_it_asks_for_starts_from_the_site_s_graph_or_the_defaults_when_that_is_off() -> None:
    out = cited(graph={"max_nodes": 20, "height": 200}, manuscripts={"graph": {"height": 500}},
                pages={"a": {"root": "S", "graph": {"max_nodes": 0}}, "b": {"root": "S", "graph": False}})
    assert out["manuscripts"] == {**DEFAULTS, "max_nodes": 20, "height": 500}
    assert out["pages"] == {"a": {**DEFAULTS, "max_nodes": 0, "height": 200}}
    assert cited(graph=False, manuscripts={"graph": True})["manuscripts"] == DEFAULTS


def test_its_mistake_names_where_it_is() -> None:
    with pytest.raises(ValueError, match=r"pages.account.graph: `nodes` is not a graph setting"):
        cited(pages={"account": {"graph": {"nodes": 3}}})
    with pytest.raises(ValueError, match=r"manuscripts.graph is a mapping of settings"):
        cited(manuscripts={"graph": "yes"})
