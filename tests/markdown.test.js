// tests/markdown.test.js
import { describe, expect, it } from "vitest";
import { renderField, renderMarkdown } from "../src/core/markdown.js";

const SCHEMES = ["ADR", "LIT", "DP"];
const md = (text) => renderMarkdown(text, SCHEMES);

describe("renderMarkdown", () => {
  it("routes a link to one of the site's own routes within the site (a page links its per-term pages)", () => {
    expect(md("[Reading](#/page/backlog-method/reading)")).toContain('<a href="#/page/backlog-method/reading">Reading</a>');
  });

  it("renders block markdown, tables included", () => {
    const html = md("# Head\n\n| a | b |\n|---|---|\n| 1 | 2 |\n");
    expect(html).toContain("<h1>Head</h1>");
    expect(html).toContain("<table>");
    expect(html).toContain("<td>1</td>");
  });

  it("escapes raw HTML rather than rendering it", () => {
    const html = md('<script>alert(1)</script> and <img src=x onerror=alert(1)>');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("refuses a javascript: link", () => {
    expect(md("[x](javascript:alert(1))")).not.toContain("href=\"javascript:");
  });

  it("routes a link to a code's file, from whatever frame it was resolved in, to that document", () => {
    expect(md("See [ADR-018](../../record/decisions.d/ADR-018.md).")).toContain('<a href="#/doc/ADR-018" data-doc="ADR-018">ADR-018</a>');
    expect(md("[it](ADR-018.md#why)")).toContain('href="#/doc/ADR-018"');
    expect(md("[tmp](record/decisions.d/ADR-tmpplzsg.md)")).toContain('href="#/doc/ADR-tmpplzsg"');
  });

  it("links a bare code of a known scheme, as luria reads a citation", () => {
    expect(md("rests on LIT-0042, not on XYZ-1")).toBe(
      '<p>rests on <a href="#/doc/LIT-0042" data-doc="LIT-0042">LIT-0042</a>, not on XYZ-1</p>\n');
  });

  it("links every bare code in a paragraph, across several text runs", () => {
    const html = md("ADR-1 and *LIT-2* and DP-3");
    for (const c of ["ADR-1", "LIT-2", "DP-3"]) expect(html).toContain(`href="#/doc/${c}"`);
  });

  it("leaves a code in backticks alone: a mention, not a citation", () => {
    expect(md("the `ADR-018` code")).toBe("<p>the <code>ADR-018</code> code</p>\n");
  });

  it("does not link a code inside a link's own text twice", () => {
    expect(md("[ADR-018 again](https://example.org/x)")).toBe(
      '<p><a href="https://example.org/x" rel="noopener" target="_blank">ADR-018 again</a></p>\n');
  });

  it("marks a relative link that names no document as not published here", () => {
    expect(md("[the DPs](../../docs/design-principles.md#dp-2)")).toBe(
      '<p><span class="unpublished" title="not published here: ../../docs/design-principles.md#dp-2">the DPs</span></p>\n');
  });

  it("shows a relative image as its alt text, rather than fetching a path the site lacks", () => {
    expect(md("![a diagram](figs/x.png)")).toBe(
      '<p><span class="unpublished" title="not published here: figs/x.png">a diagram</span></p>\n');
  });
});

describe("comments", () => {
  it("drops HTML comments, which are directives to luria, not content", () => {
    const html = md("before <!-- pattern-ok-file: x ADR-1 —\nreason --> after\n\n<!-- alone -->\n\ntext");
    expect(html).not.toContain("pattern-ok");
    expect(html).not.toContain("&lt;!--");
    expect(html).toContain("before  after");
    expect(html).toContain("<p>text</p>");
  });

  it("keeps a comment inside a code span or block as code", () => {
    expect(md("`<!-- x -->`")).toContain("<code>&lt;!-- x --&gt;</code>");
    expect(md("```\n<!-- x -->\n```")).toContain("&lt;!-- x --&gt;");
  });
});

describe("renderField", () => {
  it("leaves no markdown syntax in a summary as a list shows it", () => {
    // ADR-005's summary, which the list showed as raw text before it rendered fields.
    const html = renderField("Proposed. Each unit ([NU-ADR-071](https://github.com/dmarx/nucleation/blob/main/record/decisions.d/ADR-071.md)) "
      + "goes in `record/procedures.d/`, **squash-merged**.", SCHEMES);
    expect(html).toContain('<a href="https://github.com/dmarx/nucleation/blob/main/record/decisions.d/ADR-071.md" rel="noopener" target="_blank">NU-ADR-071</a>');
    expect(html).not.toContain("#/doc/ADR-071");
    expect(html).toContain("<code>record/procedures.d/</code>");
    expect(html).not.toMatch(/\]\(|`|\*\*/);
  });
  it("renders a string field as inline markdown, codes linked, no paragraph", () => {
    expect(renderField("rests on [ADR-1](ADR-1.md) and LIT-2", SCHEMES)).toBe(
      'rests on <a href="#/doc/ADR-1" data-doc="ADR-1">ADR-1</a> and <a href="#/doc/LIT-2" data-doc="LIT-2">LIT-2</a>');
  });

  it("links a URL a field holds, as an external link opening elsewhere", () => {
    expect(renderField("https://arxiv.org/abs/2406.01234", SCHEMES)).toBe(
      '<a href="https://arxiv.org/abs/2406.01234" rel="noopener" target="_blank">https://arxiv.org/abs/2406.01234</a>');
    expect(renderField(["https://a.org/x", "http://b.org/y"], SCHEMES)).toBe(
      '<a href="https://a.org/x" rel="noopener" target="_blank">https://a.org/x</a>, '
      + '<a href="http://b.org/y" rel="noopener" target="_blank">http://b.org/y</a>');
    expect(renderField("see https://a.org/x.", SCHEMES)).toBe(
      'see <a href="https://a.org/x" rel="noopener" target="_blank">https://a.org/x</a>.');
  });

  it("keeps a URL that names a code one external link, with no document link inside it", () => {
    expect(renderField("ADR-1 at https://x.org/record/ADR-1.md", SCHEMES)).toBe(
      '<a href="#/doc/ADR-1" data-doc="ADR-1">ADR-1</a> at <a href="https://x.org/record/ADR-1.md" rel="noopener" target="_blank">https://x.org/record/ADR-1.md</a>');
  });

  it("links only a full http(s) URL, not a bare domain or a path", () => {
    expect(renderField("example.com and record/notes.d/", SCHEMES)).toBe("example.com and record/notes.d/");
  });

  it("renders a list as its items, comma-separated, each rendered", () => {
    expect(renderField(["ADR-1", "a <b>"], SCHEMES)).toBe(
      '<a href="#/doc/ADR-1" data-doc="ADR-1">ADR-1</a>, a &lt;b&gt;');
  });

  it("renders a number or other scalar as escaped text", () => {
    expect(renderField(3, SCHEMES)).toBe("3");
    expect(renderField(true, SCHEMES)).toBe("true");
  });
});

describe("a value holding records", () => {
  // luria's `history` is the usual case: a list of {version, date, note}. Nothing here names those keys.
  const history = [
    { version: 2, date: "2026-10-18", note: "The construction restated, after ADR-9's review." },
    { version: 3, date: "2026-11-12", note: "metadata" },
  ];
  it("shows a list of records as a list, one item each, never as JSON", () => {
    const html = renderField(history, SCHEMES);
    expect(html).not.toContain("{");
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html.startsWith('<ol class="records">')).toBe(true);
  });
  it("leads each with its other values in their order, then its last text as inline markdown", () => {
    const html = renderField(history, SCHEMES);
    expect(html).toContain('<span class="record-meta">2 · 2026-10-18</span> The construction restated, after <a href="#/doc/ADR-9"');
    expect(html).toContain('<span class="record-meta">3 · 2026-11-12</span> metadata');
  });
  it("shows one record alone, and a nested value as plain text", () => {
    expect(renderField({ by: "owner", note: "a *changed* reading" }, SCHEMES))
      .toBe('<ol class="records"><li><span class="record-meta">owner</span> a <em>changed</em> reading</li></ol>');
    expect(renderField([{ at: { x: 1 }, note: "n" }], SCHEMES)).toContain("x");
  });
  it("escapes what a record holds, as any value", () => {
    expect(renderField({ a: 1, b: "<x>" }, SCHEMES)).toContain("&lt;x&gt;");
    expect(renderField({ a: "<y>", b: 2 }, SCHEMES)).toContain('<span class="record-meta">&lt;y&gt; · 2</span>');
  });
  it("leaves a list of plain values as it was", () => {
    expect(renderField(["a", "b"], SCHEMES)).toBe("a, b");
  });
});

describe("a docs page's links to files the site does not publish", () => {
  const source = { path: "record/docs.d/DOC-005.md", url: "https://github.com/o/r/blob/HEAD/" };

  it("opens them where the repository shows them, read from the page's source", () => {
    const html = renderMarkdown("See [the config](../../luria/config.py#L10) and [ADR](../decisions.d/ADR-001.md).", ["ADR"], source);
    expect(html).toContain('<a href="https://github.com/o/r/blob/HEAD/luria/config.py#L10" class="source" rel="noopener" target="_blank">the config</a>');
    expect(html).toContain('<a href="#/doc/ADR-001" data-doc="ADR-001">ADR</a>');
  });

  it("still shows one above the repository, and every one without a source, as unpublished", () => {
    expect(renderMarkdown("[x](../../../x.md)", [], source)).toContain('class="unpublished"');
    expect(renderMarkdown("[x](../../luria/config.py)", [])).toContain('class="unpublished"');
  });
});
