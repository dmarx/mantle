# mantle/search/corpus.py
"""What is embedded: a luria export's documents as text, whole or by section.

A body is cleaned of what a reader doesn't read: HTML comments (luria's
directives), link targets (the text stays), and the `# CODE: title` heading
a body opens with (the title is added back, or left out, by the caller).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import duckdb

COMMENT = re.compile(r"<!--.*?-->", re.S)
LINK = re.compile(r"!?\[([^\]]*)\]\([^)]*\)")
TITLE_HEADING = re.compile(r"\A\s*#\s[^\n]*\n")
HEADING = re.compile(r"^#{1,6}\s+", re.M)


def clean(body: str) -> str:
    text = COMMENT.sub("", body)
    text = TITLE_HEADING.sub("", text, count=1)
    text = LINK.sub(r"\1", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def sections(text: str) -> list[str]:
    """The text cut before each heading; each heading stays with its text, without its #s."""
    parts = HEADING.split(text)
    return [p.strip() for p in parts if p.strip()]


def windows(text: str, size: int = 300, overlap: int = 50) -> list[str]:
    """Runs of at most `size` words, each starting `size - overlap` after the last."""
    words = text.split()
    if len(words) <= size:
        return [" ".join(words)]
    step = size - overlap
    return [" ".join(words[i:i + size]) for i in range(0, len(words) - overlap, step)]


@dataclass(frozen=True)
class Doc:
    code: str
    scheme: str
    title: str
    lead: str  # the search fields' values, cleaned: a line per field, in the order named (ADR-021)
    text: str  # cleaned body


def load(db: Path, fields: list[str] | None = None) -> list[Doc]:
    """Each document, with the values of `fields` (default: summary) read in as its lead:
    a line per field, in the order given, its values in position order."""
    fields = ["summary"] if fields is None else fields
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{db.resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    docs = con.execute("SELECT code, scheme, title, body FROM s.documents ORDER BY code").fetchall()
    values: dict[tuple[str, str], list[str]] = {}
    if fields:
        for code, field, value in con.execute(
                "SELECT code, field, value FROM s.fields WHERE field IN (SELECT unnest(?)) "
                "ORDER BY code, field, position", [fields]).fetchall():
            values.setdefault((code, field), []).append(str(value))
    def lead(code: str) -> str:
        return "\n".join(", ".join(values[(code, f)]) for f in fields if (code, f) in values)
    return [Doc(code, scheme, title, clean(lead(code)), clean(body)) for code, scheme, title, body in docs]


def edges_of(db: Path) -> list[tuple[str, str]]:
    """The record's stated edges, (source, target), in export order."""
    con = duckdb.connect()
    con.execute("INSTALL sqlite; LOAD sqlite")
    con.execute(f"ATTACH '{db.resolve()}' AS s (TYPE sqlite, READ_ONLY)")
    return con.execute("SELECT source, target FROM s.edges").fetchall()


def chunks(docs: list[Doc], unit: str, with_title: bool) -> tuple[list[str], list[str]]:
    """(texts, codes): one chunk per document, or one per section window."""
    texts: list[str] = []
    codes: list[str] = []
    for d in docs:
        head = f"{d.title}\n" if with_title else ""
        if unit == "doc":
            parts = [f"{d.lead}\n{d.text}".strip()]
        elif unit == "section":
            parts = [w for s in sections(f"{d.lead}\n\n{d.text}") for w in windows(s)] or [""]
        else:
            raise ValueError(f"unit `{unit}` is neither doc nor section")
        for p in parts:
            texts.append(head + p)
            codes.append(d.code)
    return texts, codes
