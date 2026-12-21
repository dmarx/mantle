# tests/test_pills.py
"""views.yaml's `pills`: which field's values render as pills, and with what word and colour.
mantle gives no value a meaning of its own; every match, word and colour is the site's (ADR-016)."""

import pytest

from mantle.pills import resolve_pills

# Two schemes that group the same field differently, with names mantle has never heard of.
RECORD = {"schemes": {
    "ADR": {"fields": {"status": {"values": [
        {"value": "Active", "groups": ["in-force"]}, {"value": "Proposed", "groups": ["open"]},
        {"value": "Superseded", "groups": []}]},
        "tags": {"values": [{"value": "record"}, {"value": "process"}]}}},
    "RETRO": {"fields": {"status": {"values": [
        {"value": "Draft", "groups": ["open"]}, {"value": "Accepted", "groups": ["in-force"]}]}}},
}}


def test_rules_match_by_group_or_values_per_scheme_first_match_wins() -> None:
    spec = {"pills": {"status": [
        {"group": "in-force", "color": "green"},
        {"values": ["Superseded", "Proposed"], "color": "#888", "label": "Not yet, or no longer"},
        {"group": "open", "color": "orange"},  # Proposed matched the rule above first
    ]}}
    got = resolve_pills(spec, RECORD)
    assert got["ADR"] == {"status": {"Active": {"color": "green"},
                                     "Proposed": {"color": "#888", "label": "Not yet, or no longer"},
                                     "Superseded": {"color": "#888", "label": "Not yet, or no longer"}}}
    assert got["RETRO"] == {"status": {"Accepted": {"color": "green"}, "Draft": {"color": "orange"}}}


def test_a_configured_field_with_no_matching_rule_is_still_listed_so_its_values_show_as_plain_pills() -> None:
    got = resolve_pills({"pills": {"tags": []}}, RECORD)
    assert got["ADR"] == {"tags": {}}
    assert got["RETRO"] == {}  # RETRO has no `tags` field


@pytest.mark.parametrize("config", [{}, {"pills": None}, {"pills": {}}],
                         ids=["key absent", "key left empty", "empty mapping"])
def test_pills_are_optional_and_leaving_them_out_is_never_refused(config) -> None:
    # A site that wants no pills says nothing, or leaves `pills:` empty: every value renders as text.
    assert resolve_pills(config, RECORD) == {"ADR": {}, "RETRO": {}}


@pytest.mark.parametrize("pills, message", [
    ({"colour": []}, "`colour` is not a field with values"),
    ({"status": [{"group": "citable", "color": "red"}]}, "group `citable`.*declares no such group.*in-force, open"),
    ({"status": [{"values": ["Retired"], "color": "red"}]}, "value `Retired`.*Accepted, Active"),
    ({"status": [{"group": "open"}]}, "needs a `color`"),
    ({"status": [{"color": "red"}]}, "exactly one of `group` or `values`"),
    ({"status": [{"group": "open", "values": ["Draft"], "color": "red"}]}, "exactly one of `group` or `values`"),
    ({"status": [{"group": "open", "color": "red", "tone": "warm"}]}, "`tone` is not a rule key"),
    ({"status": {"group": "open"}}, "a list of rules"),
])
def test_anything_the_record_or_the_rule_shape_lacks_is_refused_by_name(pills, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_pills({"pills": pills}, RECORD)
