# tests/test_notes.py
"""views.yaml `notes`: which names and values offer their description, where, and what opens it."""
import pytest

from mantle.notes import resolve_notes

ICON = {"icon": True, "open": ["icon-click", "icon-hover"]}
TEXT = {"icon": False, "open": ["text-hover"]}
DEFAULT = {"infobox": {"fields": ICON, "relations": ICON, "values": ICON}, "sidebar": {"relations": ICON},
           "headers": {"fields": ICON, "relations": ICON}, "cells": {"values": TEXT}}


@pytest.mark.parametrize("config", [{}, {"notes": True}, {"notes": {}}])
def test_the_defaults(config) -> None:
    assert resolve_notes(config) == DEFAULT


@pytest.mark.parametrize("notes", [False, {"show": False}])
def test_none_at_all(notes) -> None:
    assert resolve_notes({"notes": notes}) == {}


def test_one_kind_off_everywhere() -> None:
    got = resolve_notes({"notes": {"values": False}})
    assert got == {"infobox": {"fields": ICON, "relations": ICON}, "sidebar": DEFAULT["sidebar"], "headers": DEFAULT["headers"]}


def test_one_place_off() -> None:
    got = resolve_notes({"notes": {"headers": False}})
    assert got == {k: v for k, v in DEFAULT.items() if k != "headers"}


def test_only_one_thing_on() -> None:
    assert resolve_notes({"notes": {"show": False, "infobox": {"values": True}}}) == {"infobox": {"values": ICON}}


def test_a_place_that_sets_how_does_not_turn_a_kind_back_on() -> None:
    got = resolve_notes({"notes": {"values": False, "infobox": {"open": ["icon-click"]}}})
    assert got["infobox"] == {k: {"icon": True, "open": ["icon-click"]} for k in ("fields", "relations")}


def test_what_the_site_says_for_all_beats_a_places_default() -> None:
    assert resolve_notes({"notes": {"icon": True}})["cells"]["values"] == ICON
    assert resolve_notes({"notes": {"icon": False}})["headers"] == {"fields": TEXT, "relations": TEXT}


def test_the_narrowest_entry_wins_setting_by_setting() -> None:
    got = resolve_notes({"notes": {"open": "icon-click", "values": {"open": ["icon-hover"]},
                                   "infobox": {"open": ["text-hover"], "values": {"icon": False}}}})
    assert got["infobox"] == {"fields": {"icon": True, "open": ["text-hover"]},
                              "relations": {"icon": True, "open": ["text-hover"]}, "values": TEXT}
    assert got["sidebar"]["relations"] == {"icon": True, "open": ["icon-click"]}
    assert got["cells"]["values"] == {"icon": True, "open": ["icon-hover"]}  # an icon's gesture needs the icon


def test_an_icons_gestures_go_with_the_icon() -> None:
    got = resolve_notes({"notes": {"open": ["icon-click", "text-hover"], "headers": {"icon": False}}})
    assert got["headers"]["fields"] == TEXT


@pytest.mark.parametrize("notes, message", [
    ("off", "notes is a mapping"),
    ({"colour": 1}, "`colour` is not one of its keys"),
    ({"cells": {"fields": True}}, "notes.cells: `fields` is not one of its keys"),
    ({"values": {"infobox": True}}, "notes.values: `infobox` is not one of its keys"),
    ({"icon": "yes"}, "notes.icon is true or false"),
    ({"open": ["hover"]}, "notes.open: `hover` opens nothing"),
    ({"open": []}, "`show: false` is for no note"),
    ({"icon": False, "open": ["icon-click"]}, "leaves nothing to open a note with"),
])
def test_refused_by_name(notes, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_notes({"notes": notes})
