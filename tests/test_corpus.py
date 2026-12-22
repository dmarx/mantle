# tests/test_corpus.py
from mantle.search.corpus import clean, sections, windows


def test_clean_drops_comments_keeps_link_text_and_drops_the_title_heading() -> None:
    body = "# CLAIM-1: A title\n\n<!-- pattern-ok-file: x —\nreason -->\nSee [CLAIM-2](../c/CLAIM-2.md) and ![fig](f.png).\n"
    assert clean(body) == "See CLAIM-2 and fig."


def test_clean_keeps_a_body_without_a_title_heading() -> None:
    assert clean("## Why\n\nBecause.") == "## Why\n\nBecause."


def test_sections_split_at_headings_keeping_each_heading_with_its_text() -> None:
    text = "Intro line.\n\n## One\n\nFirst.\n\n### Two\nSecond.\n"
    assert sections(text) == ["Intro line.", "One\n\nFirst.", "Two\nSecond."]


def test_sections_keep_a_heading_with_nothing_under_it_as_its_own_text() -> None:
    assert sections("## Empty\n\n## Full\n\ntext") == ["Empty", "Full\n\ntext"]


def test_windows_cut_long_text_by_words_with_overlap() -> None:
    words = " ".join(f"w{i}" for i in range(10))
    assert windows(words, size=4, overlap=1) == ["w0 w1 w2 w3", "w3 w4 w5 w6", "w6 w7 w8 w9"]
    assert windows("a b", size=4, overlap=1) == ["a b"]


def _export(tmp_path) -> "Path":
    """A two-document export, shaped as luria writes documents and fields."""
    import sqlite3
    db = tmp_path / "record.sqlite"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE documents (code TEXT, scheme TEXT, title TEXT, body TEXT)")
    con.execute("CREATE TABLE fields (code TEXT, field TEXT, position INTEGER, value TEXT)")
    con.executemany("INSERT INTO documents VALUES (?, ?, ?, ?)",
                    [("LIT-001", "LIT", "Adam", "The body."), ("LIT-002", "LIT", "SGD", "Other body.")])
    con.executemany("INSERT INTO fields VALUES (?, ?, ?, ?)",
                    [("LIT-001", "summary", 0, "An optimizer."), ("LIT-001", "keywords", 1, "momentum"),
                     ("LIT-001", "keywords", 0, "adaptive"), ("LIT-002", "keywords", 0, "plain")])
    con.commit()
    return db


def test_load_reads_summary_alone_by_default(tmp_path) -> None:
    from mantle.search.corpus import load
    docs = {d.code: d for d in load(_export(tmp_path))}
    assert (docs["LIT-001"].lead, docs["LIT-002"].lead) == ("An optimizer.", "")


def test_load_reads_the_fields_named_in_order_each_values_in_position_order(tmp_path) -> None:
    from mantle.search.corpus import load
    docs = {d.code: d for d in load(_export(tmp_path), ["keywords", "summary"])}
    assert docs["LIT-001"].lead == "adaptive, momentum\nAn optimizer."
    assert docs["LIT-002"].lead == "plain"
