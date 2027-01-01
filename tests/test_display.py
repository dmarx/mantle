# tests/test_display.py
"""views.yaml's `fields`: how a field's values look wherever the page shows them (ADR-016).
mantle gives no value, group or colour a meaning of its own; every choice is the site's."""

import pytest

from mantle.display import resolve_display

# Two schemes that group the same field differently, with names mantle has never heard of.
# ADR's `tags` is an open vocabulary; RETRO's `tags` is a plain list with no vocabulary at all.
RECORD = {"schemes": {
    "ADR": {"fields": {
        "status": {"closed": True, "values": [
            {"value": "Active", "groups": ["in-force"]}, {"value": "Proposed", "groups": ["open"]},
            {"value": "Superseded", "groups": []}]},
        "tags": {"closed": False, "values": [{"value": "record"}, {"value": "process"}]}},
        "plain": {}},
    "RETRO": {"fields": {"status": {"closed": True, "values": [
        {"value": "Draft", "groups": ["open"]}, {"value": "Accepted", "groups": ["in-force"]}]}},
        "plain": {"tags": {"many": True}, "pull_requests": {"many": True}}},
}}
PALETTE = ["#111", "#222", "#333"]


def test_colour_rules_match_by_group_or_values_per_scheme_first_match_wins() -> None:
    spec = {"fields": {"status": {"display": "pill", "colors": [
        {"group": "in-force", "color": "green"},
        {"values": ["Superseded", "Proposed"], "color": "#888", "label": "Not yet, or no longer"},
        {"group": "open", "color": "orange"},  # Proposed matched the rule above first
    ]}}}
    got = resolve_display(spec, RECORD)
    assert got["ADR"] == {"status": {"as": "pill", "values": {
        "Active": {"color": "green"},
        "Proposed": {"color": "#888", "label": "Not yet, or no longer"},
        "Superseded": {"color": "#888", "label": "Not yet, or no longer"}}}}
    assert got["RETRO"] == {"status": {"as": "pill", "values": {"Accepted": {"color": "green"}, "Draft": {"color": "orange"}}}}


def test_several_fields_can_be_pills_and_a_palette_colours_values_no_rule_names() -> None:
    spec = {"palettes": {"calm": PALETTE},
            "fields": {"status": {"display": "pill"},
                       "tags": {"display": "pill", "palette": "calm",
                                "colors": [{"values": ["record"], "label": "Record"}]}}}
    got = resolve_display(spec, RECORD)
    assert got["ADR"]["tags"] == {"as": "pill", "palette": PALETTE, "assigned": {"record": "#111", "process": "#222"},
                                  "values": {"record": {"label": "Record"}}}
    assert got["ADR"]["status"] == {"as": "pill", "values": {}}  # plain pills
    # A plain field works too, and takes a value named outright, since any value may turn up there.
    assert got["RETRO"]["tags"] == got["ADR"]["tags"]  # one colour a value, whichever scheme shows it


def test_a_palette_can_be_written_inline() -> None:
    got = resolve_display({"fields": {"tags": {"display": "pill", "palette": PALETTE}}}, RECORD)
    assert got["ADR"]["tags"]["palette"] == PALETTE


def test_an_open_vocabulary_or_plain_field_accepts_values_it_does_not_declare() -> None:
    spec = {"fields": {"tags": {"display": "pill", "colors": [{"values": ["someday"], "color": "red"}]}}}
    got = resolve_display(spec, RECORD)
    assert got["ADR"]["tags"]["values"] == {"someday": {"color": "red"}}  # declared nowhere yet
    assert got["RETRO"]["tags"]["values"] == {"someday": {"color": "red"}}


def test_text_is_a_display_too_and_a_scheme_without_the_field_gets_nothing() -> None:
    got = resolve_display({"fields": {"pull_requests": {"display": "text"}}}, RECORD)
    assert got == {"ADR": {}, "RETRO": {"pull_requests": {"as": "text"}}}


@pytest.mark.parametrize("config", [{}, {"fields": None}, {"fields": {}}, {"palettes": {"calm": PALETTE}}],
                         ids=["key absent", "key left empty", "empty mapping", "palettes but no fields"])
def test_display_is_optional_and_leaving_it_out_is_never_refused(config) -> None:
    # A site that wants no pills says nothing: every value renders as text.
    assert resolve_display(config, RECORD) == {"ADR": {}, "RETRO": {}}


@pytest.mark.parametrize("config, message", [
    ({"fields": {"colour": {"display": "pill"}}}, "`colour` is not a field of any scheme"),
    ({"fields": {"status": "pill"}}, r"fields.status must be a mapping"),
    ({"fields": {"status": {}}}, r"fields.status needs a `display` \(pill, text\)"),
    ({"fields": {"status": {"display": "badge"}}}, r"`badge` is not a display \(pill, text\)"),
    ({"fields": {"status": {"display": "text", "palette": PALETTE}}}, "`palette` and `colors` need `display: pill`"),
    ({"fields": {"status": {"display": "pill", "tone": 1}}}, "`tone` is not a field display key"),
    ({"fields": {"status": {"display": "pill", "colors": {}}}}, "colors must be a list of rules"),
    ({"fields": {"status": {"display": "pill", "colors": [{"group": "citable", "color": "red"}]}}},
     "group `citable`.*declares no such group.*in-force, open"),
    ({"fields": {"status": {"display": "pill", "colors": [{"values": ["Actve"], "color": "red"}]}}},
     "value `Actve`, which `status` doesn't allow"),
    ({"fields": {"status": {"display": "pill", "colors": [{"color": "red"}]}}}, "needs exactly one of `group` or `values`"),
    ({"fields": {"status": {"display": "pill", "colors": [{"group": "open", "values": ["Draft"], "color": "red"}]}}},
     "needs exactly one of `group` or `values`"),
    ({"fields": {"status": {"display": "pill", "colors": [{"group": "open"}]}}}, r"needs a `color` or a `label`"),
    ({"fields": {"status": {"display": "pill", "colors": [{"group": "open", "label": 3}]}}}, "`label` must be text"),
    ({"fields": {"status": {"display": "pill", "colors": ["green"]}}}, "is not a rule"),
    ({"fields": {"status": {"display": "pill", "colors": [{"group": "open", "color": "red", "tone": "x"}]}}},
     "`tone` is not a rule key"),
    ({"fields": {"tags": {"display": "pill", "palette": "loud"}}}, r"palette `loud`.*palettes:.*\(none\)"),
    ({"fields": {"tags": {"display": "pill", "palette": []}}}, "a palette is a name or a list of colours"),
    ({"palettes": {"calm": "red"}}, "palettes.calm must be a list of colours"),
    ({"palettes": ["red"]}, "`palettes` maps a name to a list of colours"),
    ({"fields": ["status"]}, "`fields` maps a field to how its values look"),
])
def test_anything_the_record_or_the_shape_lacks_is_refused_by_name(config, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_display(config, RECORD)
