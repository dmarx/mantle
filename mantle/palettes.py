# mantle/palettes.py
"""The palettes views.yaml can name, and the colours a class's members take from one (ADR-035).

    graph: {color_by: scheme, palette: tab10}     # a palette by its name, as pyplot has them
    fields:
      tags: {display: pill, palette: distinct}    # or `distinct`, colours made up as they are needed
    palettes:
      calm: ["#4e79a7", "#f28e2b"]                # the site's own, by names of its choosing

The members of a class that the record declares (its kinds of document, a
vocabulary's values) take the palette's colours in the order the record
declares them. Those the site colours itself keep theirs, and a palette's
colour that looks the same as one of those is passed over. Past the palette's
end each takes the colour farthest, to the eye, from all those in use, so no
two members share one; `distinct` is that from the start.

A member declared after the others takes the next colour and moves none. One
declared between two moves those after it: name a member under `colors` to
hold its colour. A value no vocabulary declares is picked from the palette by
its hash, and may share.

The made-up colours are mid-toned, so that each can be seen on the light page
and the dark. A named palette's are as their makers have them.
"""
from __future__ import annotations

import math
import re
from collections.abc import Iterable

from loguru import logger

DISTINCT = "distinct"
# Qualitative palettes, as matplotlib 3.11 has them; `tableau10` as d3 has it. A continuous one (viridis) is not here:
# its colours would all move with each member added.
NAMED = {name: [f"#{c}" for c in colours.split()] for name, colours in {
    "tab10": "1f77b4 ff7f0e 2ca02c d62728 9467bd 8c564b e377c2 7f7f7f bcbd22 17becf",
    "tab20": "1f77b4 aec7e8 ff7f0e ffbb78 2ca02c 98df8a d62728 ff9896 9467bd c5b0d5 8c564b c49c94 e377c2 f7b6d2 7f7f7f c7c7c7 bcbd22 dbdb8d 17becf 9edae5",
    "tab20b": "393b79 5254a3 6b6ecf 9c9ede 637939 8ca252 b5cf6b cedb9c 8c6d31 bd9e39 e7ba52 e7cb94 843c39 ad494a d6616b e7969c 7b4173 a55194 ce6dbd de9ed6",
    "tab20c": "3182bd 6baed6 9ecae1 c6dbef e6550d fd8d3c fdae6b fdd0a2 31a354 74c476 a1d99b c7e9c0 756bb1 9e9ac8 bcbddc dadaeb 636363 969696 bdbdbd d9d9d9",
    "Set1": "e41a1c 377eb8 4daf4a 984ea3 ff7f00 ffff33 a65628 f781bf 999999",
    "Set2": "66c2a5 fc8d62 8da0cb e78ac3 a6d854 ffd92f e5c494 b3b3b3",
    "Set3": "8dd3c7 ffffb3 bebada fb8072 80b1d3 fdb462 b3de69 fccde5 d9d9d9 bc80bd ccebc5 ffed6f",
    "Dark2": "1b9e77 d95f02 7570b3 e7298a 66a61e e6ab02 a6761d 666666",
    "Paired": "a6cee3 1f78b4 b2df8a 33a02c fb9a99 e31a1c fdbf6f ff7f00 cab2d6 6a3d9a ffff99 b15928",
    "Accent": "7fc97f beaed4 fdc086 ffff99 386cb0 f0027f bf5b17 666666",
    "Pastel1": "fbb4ae b3cde3 ccebc5 decbe4 fed9a6 ffffcc e5d8bd fddaec f2f2f2",
    "Pastel2": "b3e2cd fdcdac cbd5e8 f4cae4 e6f5c9 fff2ae f1e2cc cccccc",
    "okabe_ito": "000000 e69f00 56b4e9 009e73 f0e442 0072b2 d55e00 cc79a7",
    "petroff10": "3f90da ffa90e bd1f01 94a4a2 832db6 a96b59 e76300 b9ac70 717581 92dadd",
    "tableau10": "4e79a7 f28e2c e15759 76b7b2 59a14f edc949 af7aa1 ff9da7 9c755f bab0ab",
}.items()}
UNDECLARED = 24  # how many of the colours a value no vocabulary declares is picked from
NEAR = 0.05  # two colours closer than this (OKLab) are taken for one
# What a document's own node is drawn in, light and dark (index.html's --accent; tests/test_palettes.py holds them equal).
ACCENTS = ("#a4462a", "#e08a68")

Lab = tuple[float, float, float]


def _colours(value) -> bool:
    return isinstance(value, list) and bool(value) and all(isinstance(c, str) and c.strip() for c in value)


def palettes_of(config: dict) -> dict[str, list[str]]:
    """views.yaml's `palettes`, checked."""
    palettes = config.get("palettes") or {}
    if not isinstance(palettes, dict):
        raise ValueError("views.yaml: `palettes` maps a name to a list of colours")
    for name, colours in palettes.items():
        if not _colours(colours):
            raise ValueError(f"views.yaml: palettes.{name} must be a list of colours (any CSS colour)")
        if name == DISTINCT:
            raise ValueError(f"views.yaml: palettes.{DISTINCT} is mantle's name for colours it makes up; call the list something else")
    return palettes


def palette_of(where: str, value, palettes: dict[str, list[str]]) -> list[str] | str:
    """The palette a setting gives: a list, by its name (the site's before mantle's) or as written, or `distinct`."""
    if isinstance(value, str):
        if value == DISTINCT:
            return value
        if value not in palettes and value not in NAMED:
            raise ValueError(f"{where} names palette `{value}`, which is neither one of mantle's ({', '.join([DISTINCT, *NAMED])}) "
                             f"nor one `palettes:` defines ({', '.join(sorted(palettes)) or '(none)'})")
        return palettes.get(value) or NAMED[value]
    if not _colours(value):
        raise ValueError(f"{where}: a palette is a name or a list of colours")
    return value


def _lab(r: float, g: float, b: float) -> Lab:
    """OKLab of linear sRGB: a space where distance is roughly how different two colours look."""
    lms = [math.cbrt(x) for x in (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
                                  0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
                                  0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)]
    return (0.2104542553 * lms[0] + 0.7936177850 * lms[1] - 0.0040720468 * lms[2],
            1.9779984951 * lms[0] - 2.4285922050 * lms[1] + 0.4505937099 * lms[2],
            0.0259040371 * lms[0] + 0.7827717662 * lms[1] - 0.8086757660 * lms[2])


def lab_of(colour: str) -> Lab | None:
    """A hex colour's OKLab, or None for a colour written another way."""
    m = re.fullmatch(r"#([0-9a-f]{3}|[0-9a-f]{6})", colour.strip().lower())
    if not m:
        return None
    digits = m[1] if len(m[1]) == 6 else "".join(c * 2 for c in m[1])
    parts = [int(digits[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return _lab(*(p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts))


def _hex(light: float, chroma: float, hue: float) -> str | None:
    """An OKLCH colour as hex, or None where a screen can't show it."""
    a, b = chroma * math.cos(math.radians(hue)), chroma * math.sin(math.radians(hue))
    l, m, s = ((light + x * a + y * b) ** 3 for x, y in ((0.3963377774, 0.2158037573), (-0.1055613458, -0.0638541728),
                                                         (-0.0894841775, -1.2914855480)))
    rgb = (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
           -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    if not all(-1e-6 <= c <= 1 + 1e-6 for c in rgb):
        return None
    coded = (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055 for c in (min(1, max(0, c)) for c in rgb))
    return "#" + "".join(f"{round(255 * c):02x}" for c in coded)


CANDIDATES = [h for light in (0.6, 0.52, 0.7) for chroma in (0.15, 0.1, 0.05) for hue in range(0, 360, 10)
              if (h := _hex(light, chroma, hue))]


def distinct(count: int, used: Iterable[str] = ()) -> list[str]:
    """`count` colours, each the farthest from those `used` and all before it. The first of them are the same whatever
    the count. Once every candidate is taken they come round again."""
    labs = {c: lab_of(c) for c in CANDIDATES}
    taken = [lab for c in used if (lab := lab_of(c))]
    room = {c: min((math.dist(lab, t) for t in taken), default=1.0) for c, lab in labs.items()}
    out: list[str] = []
    while len(out) < min(count, len(CANDIDATES)):
        # Rounded, so that a tie falls to the earlier candidate on every machine.
        best = max(CANDIDATES, key=lambda c: round(room[c], 6))
        out.append(best)
        room = {c: min(room[c], math.dist(labs[c], labs[best])) for c in CANDIDATES}
        room[best] = -1.0
    return [out[i % len(out)] for i in range(count)]


def assign(palette: list[str] | str, members: Iterable[str], own: dict[str, str], where: str = "") -> dict:
    """`{palette, assigned}` as the page reads them: the colour of each of `members`, and the list any other value is
    picked from by its hash. `own` is the members the site colours itself."""
    wanted = [m for m in dict.fromkeys(members) if m not in own]
    listed = [] if palette == DISTINCT else palette
    held = [lab for c in own.values() if (lab := lab_of(c))]
    free = [c for c in dict.fromkeys(listed) if not (lab := lab_of(c)) or all(math.dist(lab, t) >= NEAR for t in held)]
    if odd := sorted({c for c in (*own.values(), *listed) if lab_of(c) is None}):
        if len(wanted) > len(free):
            logger.warning(f"{where}: `{odd[0]}` is no hex colour, so one made up here may look like it")
    spare = distinct(max(len(wanted) - len(free), 0 if listed else UNDECLARED), [*own.values(), *free, *ACCENTS])
    return {"palette": listed or spare[:UNDECLARED], "assigned": dict(zip(wanted, [*free, *spare]))}
