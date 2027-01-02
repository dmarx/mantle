import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { headerOf } from "../src/core/header.js";
import { shell } from "../src/core/shell.js";

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");

describe("the shell a site opens with", () => {
  const site = headerOf({ site: { title: "Nuts & <Bolts> $&</script>" } });
  const html = shell(page, site, "<nav>$&</nav>");

  it("has the site's name and its header before any script runs", () => {
    expect(html).toContain("<title>Nuts &amp; &lt;Bolts&gt; $&amp;&lt;/script&gt;</title>");
    expect(html).toContain('<header id="bar"><nav>$&</nav></header>');
    expect(html).not.toMatch(/>mantle</);
  });

  it("carries what its header was written from, which can't end the element it is in", () => {
    const json = html.match(/id="site">(.*)<\/script>/)[1];
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual(site);
  });

  it("refuses a page it can't find its place in", () => {
    expect(() => shell("<title>other</title>", site, "")).toThrow(/<title>mantle/);
  });
});

describe("what a header is given of the site", () => {
  const parts = (manifest, has) => headerOf(manifest, has).links.map((l) => l.label);

  it("is the parts it has", () => {
    expect(parts({})).toEqual(["Browse"]);
    expect(parts({ docs: { scheme: "DOC" } }, { talk: true })).toEqual(["Docs", "Record", "Talk"]);
    expect(headerOf({ repository: { url: "https://github.com/o/r", label: "GitHub", source: "x" } }, { search: true })).toMatchObject({ repository: { href: "https://github.com/o/r", label: "GitHub" }, search: true });
  });
});
