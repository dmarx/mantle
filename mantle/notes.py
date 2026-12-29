# mantle/notes.py
"""views.yaml's `notes`: where the page offers what the record says a name or
a value means, and how a reader opens it (ADR-030).

    notes:                        # optional; `notes: false` shows none
      show: true                  # false: no note
      icon: true                  # the small "i" beside what is described
      open: [icon-click, icon-hover]   # what opens a note: these, or text-hover
      values: {...}               # the same keys for one kind, wherever it is shown:
                                  # `fields`, `relations` or `values`
      cells: {...}                # the same keys for one place: `infobox`, `sidebar`,
                                  # `headers` or `cells`
      infobox:
        values: {...}             # and for one kind in one place

`infobox` is the facts at the top of a document's page and the line above
its title, `sidebar` the relations listed beside it, `headers` a list's
column headers, and `cells` the values in its rows. `true` and `false` are
short for `{show: true}` and `{show: false}`.

A setting is taken from the narrowest entry that gives it: one kind in one
place, then the place, then the kind, then `notes` itself. What no entry
gives is mantle's default: an icon a click or a resting mouse opens, and in
`cells` no icon, but a mouse resting on the value. Without an icon, notes
open by `text-hover`; with `open` naming an icon's gesture, there is an icon.
A setting that could do nothing is refused by name (DP-007).
"""

from __future__ import annotations

KINDS = {"fields", "relations", "values"}
# What each place shows a name or a value of.
PLACES = {"infobox": ("fields", "relations", "values"), "sidebar": ("relations",),
          "headers": ("fields", "relations"), "cells": ("values",)}
SETTINGS = ("show", "icon", "open")
ICON_GESTURES = ("icon-click", "icon-hover")
GESTURES = (*ICON_GESTURES, "text-hover")


def _entry(where: str, value, inner: tuple[str, ...] = ()) -> dict:
    """One entry as a mapping, its settings checked; `inner` is the entries it may hold."""
    if isinstance(value, bool):
        return {"show": value}
    if not isinstance(value, dict):
        raise ValueError(f"{where} is a mapping of settings, or true or false, not {value!r}")
    if stray := [k for k in value if k not in (*SETTINGS, *inner)]:
        raise ValueError(f"{where}: `{stray[0]}` is not one of its keys ({', '.join((*SETTINGS, *inner))})")
    for key in ("show", "icon"):
        if key in value and not isinstance(value[key], bool):
            raise ValueError(f"{where}.{key} is true or false, not {value[key]!r}")
    if "open" not in value:
        return value
    gestures = [value["open"]] if isinstance(value["open"], str) else value["open"]
    if not isinstance(gestures, list) or not gestures:
        raise ValueError(f"{where}.open lists what opens a note ({', '.join(GESTURES)}); `show: false` is for no note")
    if stray := [g for g in gestures if g not in GESTURES]:
        raise ValueError(f"{where}.open: `{stray[0]}` opens nothing ({', '.join(GESTURES)})")
    return {**value, "open": gestures}


def _settle(where: str, place: str, given: dict) -> dict | None:
    """The settings of one kind in one place, from what the site gives; None for no note."""
    if not given.get("show", True):
        return None
    asked = given.get("open")
    icon = given.get("icon")
    if icon is None:
        icon = place != "cells" or any(g in ICON_GESTURES for g in asked or ())
    # A gesture on an icon that isn't there is dropped, so a general `open` can stand beside one place's `icon: false`.
    gestures = [g for g in GESTURES if g in (asked or (ICON_GESTURES if icon else ("text-hover",))) and (icon or g == "text-hover")]
    if not gestures:
        raise ValueError(f"{where}: `icon: false` leaves nothing to open a note with ({', '.join(asked)}); "
                         "add `text-hover` to `open`, or say `show: false`")
    return {"icon": icon, "open": gestures}


def resolve_notes(config: dict) -> dict[str, dict[str, dict]]:
    """{place: {kind: {icon, open}}}, without what shows no note."""
    top = _entry("notes", config.get("notes", True), (*sorted(KINDS), *PLACES))
    by_kind = {k: _entry(f"notes.{k}", top[k]) for k in KINDS if k in top}
    places = {}
    for place, kinds in PLACES.items():
        here = _entry(f"notes.{place}", top.get(place, {}), kinds)
        settled = {}
        for kind in kinds:
            own = _entry(f"notes.{place}.{kind}", here.get(kind, {}))
            given = {k: v for entry in (top, by_kind.get(kind, {}), here, own) for k, v in entry.items() if k in SETTINGS}
            if (how := _settle(f"notes, {kind} in {place}", place, given)) is not None:
                settled[kind] = how
        if settled:
            places[place] = settled
    return places
