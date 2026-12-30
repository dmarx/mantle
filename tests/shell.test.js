// tests/shell.test.js
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shell } from "../src/core/shell.js";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const nav = (html) => html.match(/<nav>.*<\/nav>/)[0];

describe("the shell a site opens with", () => {
  it("has the site's name before any script runs", () => {
    const html = shell(page, { site: { title: "Nuts & <Bolts> $&" } });
    expect(html).toContain("<title>Nuts &amp; &lt;Bolts&gt; $&amp;</title>");
    expect(html).toContain('href="#/">Nuts &amp; &lt;Bolts&gt; $&amp;</a>');
    expect(html).not.toMatch(/>mantle</);
    expect(nav(html)).toMatch(/docs" hidden>Docs.*>Browse<.*repository" hidden>/);
  });

  it("links the docs and the repository where there are some", () => {
    const html = nav(shell(page, { docs: { scheme: "DOC" }, repository: { url: "https://github.com/o/r", label: "GitHub" } }));
    expect(html).toContain('data-part="docs">Docs</a>');
    expect(html).toContain(">Record</a>");
    expect(html).toContain('href="https://github.com/o/r" rel="noopener" target="_blank">GitHub</a>');
  });

  it("offers no page of its own for search, which the bar has on every page", () => {
    expect(nav(page)).not.toContain("#/search");
  });

  it("refuses a page it can't find its place in", () => {
    expect(() => shell("<title>other</title>", {})).toThrow(/<title>mantle/);
  });
});
