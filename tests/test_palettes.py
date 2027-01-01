# tests/test_palettes.py
"""The colours a palette gives a class's members, listed or generated (ADR-035)."""
import math
from itertools import combinations
from pathlib import Path

import pytest

from mantle.display import resolve_display
from mantle.neighbourhood import resolve_cited, resolve_neighbourhood
from mantle.palettes import ACCENTS, CANDIDATES, DISTINCT, NAMED, assign, distinct, lab_of, palette_of, palettes_of


def apart(colours) -> float:
    return min(math.dist(lab_of(a), lab_of(b)) for a, b in combinations(colours, 2))


def test_a_colour_is_read_as_the_eye_has_it() -> None:
    assert lab_of("#fff") == pytest.approx((1, 0, 0), abs=1e-3)
    assert lab_of("#ff0000") == pytest.approx((0.628, 0.225, 0.126), abs=1e-3)
    assert lab_of("green") is None


def test_generated_colours_are_the_same_each_time_and_far_apart() -> None:
    assert distinct(20) == distinct(20)
    assert apart(distinct(8)) > 0.12 and apart(distinct(20)) > 0.06
    assert distinct(8) == distinct(20)[:8]


def test_each_can_be_seen_on_the_light_page_and_the_dark() -> None:
    def luminance(c):
        parts = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        return sum(w * (p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4) for w, p in zip((0.2126, 0.7152, 0.0722), parts))

    def contrast(a, b):
        hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
        return (hi + 0.05) / (lo + 0.05)
    assert min(contrast(c, paper) for c in CANDIDATES for paper in ("#fbfaf6", "#16150f")) > 2


def test_a_member_declared_last_is_given_a_colour_and_moves_none() -> None:
    before = assign(DISTINCT, ["A", "B", "C"], {})["assigned"]
    after = assign(DISTINCT, ["A", "B", "C", "D"], {})["assigned"]
    assert {k: after[k] for k in before} == before
    assert after["D"] not in before.values()


def test_the_site_s_own_colours_are_kept_and_kept_clear_of() -> None:
    own = {"A": distinct(1)[0], "B": distinct(2)[1]}
    got = assign(DISTINCT, ["A", "B", "C", "D"], own)["assigned"]
    assert set(got) == {"C", "D"}
    assert apart([*own.values(), *got.values(), *ACCENTS]) > 0.1


def test_a_named_palette_is_taken_in_order_as_pyplot_has_it() -> None:
    tab10 = palette_of("x", "tab10", {})
    assert tab10[:2] == ["#1f77b4", "#ff7f0e"] and len(tab10) == 10
    assert list(assign(tab10, "ABC", {})["assigned"].values()) == tab10[:3]
    assert palette_of("x", "tab10", {"tab10": ["#111"]}) == ["#111"]  # the site's own of that name


def test_past_a_palette_s_end_the_colours_are_made_up_not_repeated() -> None:
    got = list(assign(NAMED["tab10"], map(str, range(14)), {})["assigned"].values())
    assert got[:10] == NAMED["tab10"] and len(set(got)) == 14 and set(got[10:]) <= set(CANDIDATES)


def test_a_colour_the_site_has_used_is_passed_over() -> None:
    got = assign(["#4e79a7", "#f28e2b", "teal"], "ABC", {"X": "#4e79a8"})["assigned"]
    assert [got["A"], got["B"]] == ["#f28e2b", "teal"] and got["C"] in CANDIDATES


def test_every_named_palette_is_colours_with_none_twice() -> None:
    assert all(lab_of(c) for colours in NAMED.values() for c in colours)
    assert all(len(set(colours)) == len(colours) for colours in NAMED.values())


def test_more_members_than_colours_come_round_again() -> None:
    many = distinct(len(CANDIDATES) + 3)
    assert len(set(many)) == len(CANDIDATES) and many[-3:] == many[:3]


def test_an_undeclared_value_is_picked_from_the_palette_itself() -> None:
    assert assign(["#111", "#222"], [], {"X": "#111"}) == {"palette": ["#111", "#222"], "assigned": {}}
    assert len(assign(DISTINCT, ["A"], {})["palette"]) == 24


def test_the_accents_are_the_page_s() -> None:
    page = (Path(__file__).parent.parent / "index.html").read_text()
    assert all(f"--accent: {c};" in page for c in ACCENTS)


@pytest.mark.parametrize("value, says", [
    ("viridis", r"neither one of mantle's \(distinct, tab10, .*nor one `palettes:` defines \(\(none\)\)"),
    ([], "a palette is a name or a list of colours"), ({"generate": "x"}, "a palette is a name or a list of colours"),
])
def test_a_palette_that_means_nothing_is_refused(value, says) -> None:
    with pytest.raises(ValueError, match=says):
        palette_of("x", value, {})


def test_a_site_can_t_take_the_name_of_the_colours_made_up() -> None:
    with pytest.raises(ValueError, match="palettes.distinct is mantle's name"):
        palettes_of({"palettes": {"distinct": ["#111"]}})


RECORD = {"schemes": {
    "ADR": {"fields": {"status": {"closed": True, "values": [{"value": "Active"}, {"value": "Draft"}]}}, "plain": {}, "references": {}},
    "DP": {"fields": {"status": {"closed": True, "values": [{"value": "Draft"}, {"value": "Old"}]}}, "plain": {}, "references": {}}}}


def test_a_value_s_pill_is_one_colour_in_every_scheme() -> None:
    spec = {"fields": {"status": {"display": "pill", "palette": DISTINCT, "colors": [{"values": ["Active"], "color": "#3b7d3a"}]}}}
    got = resolve_display(spec, RECORD)
    assert got["ADR"]["status"]["assigned"] == got["DP"]["status"]["assigned"]
    assert set(got["DP"]["status"]["assigned"]) == {"Draft", "Old"}


def test_a_graph_s_kinds_are_coloured_with_no_list_of_them() -> None:
    config = {"graph": {"color_by": "scheme", "palette": DISTINCT, "colors": {"ADR": "#4e79a7"}}}
    more = {"schemes": {**RECORD["schemes"], "NEW": RECORD["schemes"]["DP"]}}
    before, after = (resolve_neighbourhood(config, r, {}, {})["ADR"]["assigned"] for r in (RECORD, more))
    assert set(before) == {"DP"} and set(after) == {"DP", "NEW"} and before["DP"] == after["DP"]


def test_a_graph_that_starts_from_the_site_s_avoids_its_own_colours() -> None:
    config = {"graph": {"color_by": "scheme", "palette": DISTINCT}, "manuscripts": {"graph": {"colors": {"ADR": "#4e79a7"}}}}
    got = resolve_cited(config, RECORD, {}, {})["manuscripts"]
    assert set(got["assigned"]) == {"DP"}
    assert apart([got["assigned"]["DP"], "#4e79a7"]) > 0.1
