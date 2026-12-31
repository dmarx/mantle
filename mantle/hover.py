# mantle/hover.py
"""views.yaml's `hover`: the text a link to a document shows when the pointer
rests on it, wherever a page links one: prose, a list, the sidebar, a note.

    hover: "{title}"                  # site-wide: a format over the document's fields
    schemes:
      CLAIM:
        hover: "{title} ({status})"   # a scheme's own; `hover: null` gives it none

A format names fields in braces: the export's columns (`code`, `title`,
`status`, `date`, `number`, `scheme`) or any field of the document's
frontmatter (`{summary}`). A field the document lacks reads as nothing, a
list as its values joined with ", ", and the text is plain: one line, a
link's text without its target. A document whose text comes out empty gets
no hover. Without `hover` anywhere, no link has one. A field no scheme it
applies to has is refused by name (DP-007).

The text is filled here, at build time, into `hovers.parquet` (code, text),
so the page only looks it up.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

from .views import DOCUMENT_COLUMNS

FIELD = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)\}")
LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
COLUMNS = DOCUMENT_COLUMNS | {"scheme"}


def _format(where: str, value) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError(f"views.yaml: `{where}` is a format, such as \"{{title}}\", not {type(value).__name__}")
    return value


def resolve_hover(config: dict, record: dict, present: dict[str, set[str]]) -> dict[str, str]:
    """Each scheme's hover format; a scheme with none is left out."""
    schemes = record["schemes"]
    known = {s: COLUMNS | set(spec["fields"]) | set(spec["plain"]) | present.get(s, set())
             for s, spec in schemes.items()}
    default = _format("hover", config.get("hover"))
    own = {s: e for s, e in (config.get("schemes") or {}).items() if isinstance(e, dict) and "hover" in e}
    if default is not None:
        for name in FIELD.findall(default):
            if not any(name in known[s] for s in schemes if s not in own):
                raise ValueError(f"views.yaml: `hover` names `{{{name}}}`, a field no scheme it applies to has "
                                 f"({', '.join(s for s in schemes if s not in own)})")
    out: dict[str, str] = {}
    for scheme in schemes:
        if scheme in own:
            fmt = _format(f"schemes.{scheme}.hover", own[scheme]["hover"])
            for name in FIELD.findall(fmt or ""):
                if name not in known[scheme]:
                    raise ValueError(f"views.yaml: `schemes.{scheme}.hover` names `{{{name}}}`, "
                                     f"which {scheme} documents don't have")
        else:
            fmt = default
        if fmt is not None:
            out[scheme] = fmt
    return out


def _value(v) -> str:
    if v is None:
        return ""
    if isinstance(v, list):
        return ", ".join(_value(x) for x in v if x is not None)
    return str(v)


def hover_text(fmt: str, row: dict) -> str:
    """`fmt` filled from a `docs` row and its frontmatter, as one line of plain text."""
    fields = {**json.loads(row.get("frontmatter") or "{}"), **{k: v for k, v in row.items() if k != "frontmatter"}}
    text = FIELD.sub(lambda m: _value(fields.get(m[1])), fmt)
    return " ".join(LINK.sub(r"\1", text).split())


def write_hovers(con, formats: dict[str, str], target: Path) -> bool:
    """Write `hovers.parquet` from the `docs` table; False, writing nothing, when no scheme has a hover."""
    if not formats:
        return False
    cur = con.execute("SELECT * FROM docs WHERE scheme IN (SELECT unnest(?)) ORDER BY code", [list(formats)])
    names = [d[0] for d in cur.description]
    codes, texts = [], []
    for values in cur.fetchall():
        row = dict(zip(names, values))
        text = hover_text(formats[row["scheme"]], row)
        if text:
            codes.append(row["code"])
            texts.append(text)
    target.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.table({"code": pa.array(codes, pa.string()), "text": pa.array(texts, pa.string())}),
                   target / "hovers.parquet", row_group_size=2048)
    return True
