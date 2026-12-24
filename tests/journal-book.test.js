// tests/journal-book.test.js
// A journal's books and index, as luria wrote them (luria/journal.py, its book templates).
import { describe, expect, it } from "vitest";
import { Slugger, headings, books, bookText, indexText } from "../src/core/journal-book.js";

describe("Slugger", () => {
  it("disambiguates repeats as github-slugger does, rereading the counter", () => {
    const s = new Slugger();
    expect(["Notes", "Notes 1", "Notes", "`a.b` — c!"].map((h) => s.slug(h)))
      .toEqual(["notes", "notes-1", "notes-2", "ab--c"]);
  });
  it("reads a heading's text without its html tags", () => {
    expect(new Slugger().slug('<a id="x"></a>Hello <b>World</b>')).toBe("hello-world");
  });
});

describe("headings", () => {
  it("skips fenced blocks, a fence closed only by one as long", () => {
    expect(headings("# A\n````\n# no\n```\n# no\n````\n## B ##\n~~~\n# no\n~~~")).toEqual(["A", "B"]);
  });
});

const journal = { name: "devlog", title: "Development log", blurb: "What was learned.", granularity: "month",
  dir: "record/devlog.d" };
const entry = (created, title, body = "Body.", tags = []) => ({ created, title, body, tags, path: `record/devlog.d/${created.slice(0, 10).replaceAll("-", "/")}/x.md` });

describe("books", () => {
  it("groups entries by period, oldest first, the timestamp breaking no tie but the path", () => {
    const grouped = books(journal, [entry("2026-12-05T12:00:00", "B"), entry("2026-11-30T09:05:00", "A"),
      entry("2026-12-01T00:00:00", "C")]);
    expect(Object.keys(grouped)).toEqual(["2026-11", "2026-12"]);
    expect(grouped["2026-12"].map((e) => e.title)).toEqual(["C", "B"]);
  });
});

describe("bookText", () => {
  it("lays out a book as luria's template did: contents linking the heading's slug, sections keyed by timestamp", () => {
    const filed = [entry("2026-12-05T12:00:00", "Notes", "## Notes\n\nx"), entry("2026-12-07T09:43:00", "Notes", "y", ["a", "b"])];
    expect(bookText(journal, filed, (t) => t)).toBe(
      "# Development log — December 2026\n\n2 entries. [All books](README.md).\n\n## Contents\n\n" +
      "- [5 Dec 12:00 — Notes](#notes)\n- [7 Dec 09:43 — Notes](#notes-2)\n\n" +
      '---\n\n<a id="20261205120000"></a>\n\n## Notes\n\n*2026-12-05 12:00:00*\n\n## Notes\n\nx\n\n' +
      '---\n\n<a id="20261207094300"></a>\n\n## Notes\n\n*2026-12-07 09:43:00 · a · b*\n\ny\n');
  });
});

describe("indexText", () => {
  it("puts the current book's entries first, newest first, then the shelf", () => {
    const grouped = books(journal, [entry("2026-11-30T09:05:00", "A"), entry("2026-12-05T12:00:00", "B"),
      entry("2026-12-06T08:00:00", "C")]);
    expect(indexText(journal, grouped)).toBe(
      "# Development log\n\nWhat was learned.\n\n## Currently — [December 2026](2026-12.md)\n\n" +
      "- [6 Dec 08:00 — C](2026-12.md#c)\n- [5 Dec 12:00 — B](2026-12.md#b)\n\n" +
      "## All books\n\n3 entries across 2 books, newest first.\n\n| Book | Entries | First | Last |\n|---|--:|---|---|\n" +
      "| [2026-12](2026-12.md) | 2 | 2026-12-05 | 2026-12-06 |\n| [2026-11](2026-11.md) | 1 | 2026-11-30 | 2026-11-30 |\n");
  });
  it("says nothing is filed when nothing is", () => {
    expect(indexText(journal, {})).toBe("# Development log\n\nWhat was learned.\n\nNothing filed yet.\n");
  });
});
