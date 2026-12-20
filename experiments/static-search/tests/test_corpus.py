# experiments/static-search/tests/test_corpus.py
from corpus import clean, sections, windows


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
