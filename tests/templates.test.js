// tests/templates.test.js
// Pages laid out from a template (ADR-tmpy9oim): one .mdx file, compiled as the build compiles it, written
// as markdown and shown in a browser.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { SHIPPED, buildTemplates, buildSurface, loadTemplates, templatesOf, toMarkdown } from "../scripts/templates.mjs";
import { outputs, pages } from "../scripts/publish.mjs";
import { JSDOM } from "jsdom";

const PAGE = `import { EntryLink, Image, Markdown, Passage, Table, useRows, useTerm } from "mantle"
import { Beat } from "./beat.jsx"

<Beat />

<Passage code="SEC-001" level={1} />

A *term*: {useTerm().label}. [The notes](../notes/a.md), [works](#/page/works).

![A crystal](../static/ice.png)

<Table rows={useRows("counts")} columns={[
  { header: "scheme", value: "scheme" },
  { header: "entry", value: (r) => <><EntryLink code={r.code} />: <Markdown inline>{r.title}</Markdown></> },
  false && { header: "never", value: "nothing" },
]} />

<ul>{useRows("counts").map((r) => <li key={r.code}><EntryLink code={r.code} /> — <Markdown inline>{r.title}</Markdown> <em>({r.scheme})</em></li>)}</ul>
`;
const BEAT = `import { useEffect, useState } from "react"
export function Beat() {
  const [on, setOn] = useState(false)
  useEffect(() => { setOn(true); globalThis.beating = true; return () => { globalThis.beating = false } }, [])
  return <p>{on ? "beating" : "still"}</p>
}`;
const ROWS = [{ scheme: "CLAIM", code: "CLAIM-1", title: "Whether `rests_on` holds, with *care* | <name>" }, { scheme: "TERM", code: "TERM-2", title: "plain_words [here]" }];
const TERM = { value: "ice", label: "Ice_forms", blurb: "", vocabulary: "lines" };
const PUBLICATION = {
  queries: { counts: { select: "sql", sql: "SELECT :term, :vocabulary" }, listed: { select: "documents", scheme: "DP" } }, files: [],
};

let root;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "mantle-templates-"));
  for (const dir of ["templates", "static"]) mkdirSync(join(root, dir));
  writeFileSync(join(root, "templates/page.mdx"), PAGE);
  writeFileSync(join(root, "templates/beat.jsx"), BEAT);
  writeFileSync(join(root, "templates/broken.mdx"), 'import { useRows } from "mantle"\n\n{useRows(globalThis.document && globalThis.late ? "late" : "counts").length}');
  writeFileSync(join(root, "templates/term.mdx"), 'import { useTerm } from "mantle"\n\n# {useTerm().lable}');
  writeFileSync(join(root, "templates/column.mdx"), 'import { Table, useRows } from "mantle"\n\n<Table rows={useRows("counts")} columns={[{ header: "x", value: "nope" }]} />');
  writeFileSync(join(root, "templates/asks.mdx"), 'import { useRows } from "mantle"\n\n{useRows("nowhere").length}');
  writeFileSync(join(root, "templates/lists.mdx"), 'import { useRows } from "mantle"\n\n{useRows("listed").length}');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

// DuckDB stands in as what it returns for the queries publish.mjs runs.
const DOC = { code: "SEC-001", title: "About {term.label}", frontmatter: "{}", body: "# SEC-001: About\n\nKeeps its\nlines, `{term.value}` and CLAIM-1." };
const con = (asked = []) => ({
  query(sql) {
    asked.push(sql);
    const rows = sql.startsWith("SELECT code, path") ? [["SEC-001", "record/passages.d/SEC-001.md"], ["CLAIM-1", "record/claims.d/CLAIM-1.md"], ["TERM-2", "record/terms.d/TERM-2.md"]].map(([code, path]) => ({ code, path }))
      : sql.includes("WHERE code = 'SEC-001'") ? [DOC] : sql.includes("WHERE code =") ? [] : ROWS;
    return { toArray: () => rows.map((r) => ({ toJSON: () => r })) };
  },
});
const publication = async (bound) => {
  const p = { ...PUBLICATION, ...bound };
  return { ...p, render: await loadTemplates(p, root) };
};

describe("a template written as markdown", () => {
  it("is a file of the record: linked from where it lands, its entries' text as they wrote it", async () => {
    const file = { name: "maps", layout: "template", template: "templates/page.mdx", output: "docs/maps/{term}.md", each: "lines", terms: [TERM] };
    const asked = [];
    const [{ output, text }] = outputs(con(asked), await publication({ files: [file], site: "https://x.example/" }), file, root);
    expect(output).toBe("docs/maps/ice.md");
    expect(text.split("\n")[0]).toContain("from templates/page.mdx for `ice` (views.yaml `files.maps`)");
    expect(text).toContain("# About Ice_forms\n\nKeeps its\nlines, `ice` and [CLAIM-1](../../record/claims.d/CLAIM-1.md).");
    expect(text).toContain("[The notes](../../notes/a.md), [works](https://x.example/#/page/works)");
    expect(text).toContain("![A crystal](../../static/ice.png)");
    expect(text).toContain("- [CLAIM-1](../../record/claims.d/CLAIM-1.md) — Whether `rests_on` holds, with *care* | <name> *(CLAIM)*");
    expect(text).not.toContain("never");
    expect(asked).toContain("SELECT 'ice', 'lines'");
  });

  it("is a page's text, with codes left for the site to link, and says what the page reads", async () => {
    const page = { name: "map", template: "templates/page.mdx", each: "lines", terms: [TERM] };
    const [p] = pages(con(), await publication({ pages: [page] }));
    expect(p.path).toBe("map/ice.md");
    expect(p.text).toContain("- CLAIM-1 — Whether `rests_on` holds");
    expect(p.read).toEqual({ term: { ...TERM, code: null }, rows: { counts: ROWS }, images: { "../static/ice.png": "static/ice.png" },
      compositions: {}, passages: { "SEC-001": { title: "About Ice_forms", body: "Keeps its\nlines, `ice` and CLAIM-1." } } });
  });

  describe("a page laid out from a passage, shown whole", () => {
    const SEC = (code, more, body) => ({ code, title: `T ${code}`, frontmatter: JSON.stringify(more), body: `# ${code}: T\n\n${body}` });
    const DOCS = { "SEC-010": SEC("SEC-010", { parts: ["SEC-011"], query: "listing" }, "Opens with CLAIM-1."), "SEC-011": SEC("SEC-011", {}, "A part for {term.label}."), "SEC-012": SEC("SEC-012", { parts: ["SEC-099"] }, "x") };
    const over = () => { const c = con(); return { query: (sql) => { const d = Object.values(DOCS).find((x) => sql.includes(`WHERE code = '${x.code}'`)); return d ? { toArray: () => [{ toJSON: () => d }] } : c.query(sql); } }; };
    const queries = { listing: { select: "sql", sql: "SELECT 1", layout: "list", item: "{code}: {scheme}" } };
    const bind = async (source, more = {}) => { writeFileSync(join(root, "templates/whole.jsx"), source); return publication({ queries, pages: [{ name: "w", template: "templates/whole.jsx", terms: [TERM] }], ...more }); };
    const WHOLE = 'import { Composition } from "mantle";\nexport default () => <><p>Above</p><Composition root="SEC-010" /></>;';

    it("is what the page would be without the template: its passage, its query and its parts", async () => {
      const made = await bind(WHOLE);
      const [{ text, read }] = pages(over(), made);
      const [{ text: plain }] = pages(over(), { ...made, pages: [{ name: "w", root: "SEC-010", terms: [TERM] }] });
      expect(plain).toContain("# T SEC-010\n\nOpens with CLAIM-1.");
      expect(plain).toContain("## T SEC-011\n\nA part for Ice_forms.");
      expect(text).toBe(`Above\n\n${plain}`);
      expect(read.compositions).toEqual({ "SEC-010": plain.trim() });
    });

    it("has its links written from where a file lands", async () => {
      const file = { name: "w", layout: "template", template: "templates/whole.jsx", output: "docs/w/{term}.md", terms: [TERM] };
      expect(outputs(over(), await bind(WHOLE, { files: [file] }), file)[0].text).toContain("Opens with [CLAIM-1](../../record/claims.d/CLAIM-1.md).");
    });

    it("is refused by name where there is none, or its part is missing", async () => {
      const refused = async (at) => pages(over(), await bind(WHOLE.replace("SEC-010", at)));
      await expect(refused("SEC-098")).rejects.toThrow("templates/whole.jsx: the composition's root SEC-098 is no document here");
      await expect(refused("SEC-012")).rejects.toThrow("SEC-012 lists part SEC-099");
      await expect(refused("term")).rejects.toThrow('<Composition root="term" /> is for a page per term whose terms are documents');
    });
  });

  it("escapes a template's own text, so it reads as it was meant", () => {
    expect(toMarkdown("<p>a *b* [c]</p>")).toBe("a \\*b\\* \\[c]\n");
  });
});

describe("what a template asks for and can't have is refused by name", () => {
  const laid = async (template) => pages(con(), await publication({ pages: [{ name: "x", template }] }));
  it("names a template that is no file", () => expect(laid("templates/gone.mdx")).rejects.toThrow("templates/gone.mdx, which is no file"));
  it("names a query views.yaml does not define", () => expect(laid("templates/asks.mdx")).rejects.toThrow("`nowhere`, which views.yaml does not define"));
  it("names a query that gives no rows", () => expect(laid("templates/lists.mdx")).rejects.toThrow("selects `documents`"));
  it("gives a term of a vocabulary all a term may have, what it lacks as nothing", async () => {
    writeFileSync(join(root, "templates/plain.jsx"), 'import { useTerm } from "mantle";\nexport default () => { const t = useTerm(); return <p>{t.code === null ? "no code" : "a code"}, {t.index?.title ?? "no index"}, {t.definition ? "defined" : "undefined"}, {JSON.stringify(t).includes(t.label) && "whole"}</p>; };');
    const { code, ...plain } = TERM;
    const file = { name: "maps", layout: "template", template: "templates/plain.jsx", output: "{term}.md", terms: [plain] };
    expect(outputs(con(), await publication({ files: [file] }), file)[0].text).toContain("no code, no index, undefined, whole");
  });

  it("compiles as mantle does, whatever tsconfig.json the repository has", async () => {
    writeFileSync(join(root, "tsconfig.json"), '{"compilerOptions": {"jsx": "react-jsx", "jsxImportSource": "preact"}}');
    writeFileSync(join(root, "templates/tag.jsx"), "export default () => <p>here</p>;");
    try { expect((await loadTemplates({ files: [{ template: "templates/tag.jsx" }] }, root))("templates/tag.jsx", {})).toContain("here"); } finally { rmSync(join(root, "tsconfig.json")); }
  });

  it("names the file and the fields there are, for a field of the term misspelled", async () => {
    const render = await loadTemplates({ files: [{ template: "templates/term.mdx" }] }, root);
    expect(() => render("templates/term.mdx", { term: TERM })).toThrow("templates/term.mdx: `term.lable` is no field of term, which has value, label, blurb, vocabulary");
  });
  it("names a column the query lacks", () => expect(laid("templates/column.mdx")).rejects.toThrow("shows `nope`, which the query does not return; it returns scheme, code, title"));
  it("names a passage that is no document, and an image outside the repository", () => {
    const { surface } = buildSurface({ template: "templates/x.mdx", source: { passage: () => null, linked: (t) => t } });
    expect(() => surface.passage("SEC-9")).toThrow("SEC-9, which is no document");
    expect(() => surface.image("../../x.png")).toThrow("outside the repository");
    expect(() => surface.image("https://x.example/x.png")).toThrow("is a file of the repository");
  });
  it("finds each template once, and none where there are none", async () => {
    expect(templatesOf({ pages: [{ template: "a" }, { root: "S" }], files: [{ template: "a" }, { template: "b" }] })).toEqual(["a", "b"]);
    expect(await loadTemplates({ pages: [{ root: "S" }] }, null)).toBe(null);
  });
});

describe("a template in the browser", () => {
  const manifest = { schemes: ["CLAIM", "TERM", "SEC"], images: [], repository: { source: "https://git.example/blob/HEAD/" } };
  const base = new URL("https://site.example/data/images/");
  let mount;
  let read;
  let shower;
  // A browser for these alone: esbuild, which compiles the templates above, does not run in vitest's.
  beforeAll(async () => {
    const { window } = new JSDOM("", { url: "https://site.example/" });
    for (const name of ["document", "Node", "Element", "HTMLElement", "HTMLIFrameElement"]) vi.stubGlobal(name, window[name]);
    vi.stubGlobal("window", window);
    ({ shower } = await import("../src/safe-html.js"));
    const out = join(root, "site");
    await buildTemplates({ templates: ["templates/page.mdx", "templates/broken.mdx"], root }, out);
    ({ mount } = await import(/* @vite-ignore */ pathToFileURL(join(out, "templates.js")).href));
    [{ read }] = pages(con(), await publication({ pages: [{ name: "map", template: "templates/page.mdx", terms: [TERM] }] }));
  });
  afterAll(() => vi.unstubAllGlobals());
  const shown = async (template) => {
    const node = document.createElement("article");
    return { node, leave: await mount(node, { template, data: read, base, show: shower(template, manifest, base) }) };
  };

  it("shows the same page, links it, runs its components, and takes them down", async () => {
    const { node, leave } = await shown("templates/page.mdx");
    expect(node.querySelector("h1").textContent).toBe("About Ice_forms");
    expect([...node.querySelectorAll("th")].map((t) => t.textContent)).toEqual(["scheme", "entry"]);
    const [link] = node.querySelectorAll("td a");
    expect([link.getAttribute("href"), link.dataset.doc]).toEqual(["#/doc/CLAIM-1", "CLAIM-1"]);
    expect(node.querySelector("td:last-child").textContent).toBe("CLAIM-1: Whether rests_on holds, with care | <name>");
    expect(node.querySelector("img").src).toBe("https://site.example/data/images/static/ice.png");
    const href = (text) => [...node.querySelectorAll("a")].find((a) => a.textContent === text).getAttribute("href");
    expect(href("The notes")).toBe("https://git.example/blob/HEAD/notes/a.md");
    expect(href("works")).toBe("#/page/works");
    await vi.waitFor(() => expect(node.textContent).toContain("beating"));
    expect(globalThis.beating).toBe(true);
    leave();
    expect(globalThis.beating).toBe(false);
  });

  it("fails by name on a query it did not read when the site was built", async () => {
    globalThis.late = true;
    await expect(shown("templates/broken.mdx")).rejects.toThrow("the query `late`, which it did not ask for");
  });
});

describe("a template built on one of mantle's", () => {
  const built = async (source) => { writeFileSync(join(root, "templates/on.jsx"), source); await buildTemplates({ site: { document: "templates/on.jsx" }, root }, join(root, "out")); return readdirSync(join(root, "out")).map((f) => readFileSync(join(root, "out", f), "utf8")).join("\n"); };

  it("shows it with things around it, or takes its sections", async () => {
    const out = await built('import Document, { Header, Links } from "mantle/pages/document";\nexport default () => <><p>before</p><Document /><Header /><Links /></>;');
    expect([out.includes("before"), out.includes("No typed relations")]).toEqual([true, true]);
  });

  it("is refused by name for a page there isn't, or a section it hasn't", async () => {
    await expect(built('import X from "mantle/pages/footer";\nexport default X;')).rejects.toThrow("mantle has no page footer; it has browse, chapter, docs");
    await expect(built('import { Foot } from "mantle/pages/document";\nexport default Foot;')).rejects.toThrow('No matching export in "templates/document.jsx" for import "Foot"');
  });

  it("finds every page", () => built(`${Object.keys(SHIPPED).map((n, i) => `import P${i} from "mantle/pages/${n}";`).join("\n")}\nexport default () => <>{[${Object.keys(SHIPPED).map((_, i) => `P${i}`).join(", ")}].length}</>;`).then(() => {}));
});

describe("the templates mantle ships (ADR-tmpu7xfp)", () => {
  const built = (out) => Object.fromEntries(readdirSync(out).map((f) => [f, readFileSync(join(out, f), "utf8")]));

  it("work from a site's own repository, copied as they are", async () => {
    expect(Object.keys(SHIPPED)).toEqual(["browse", "chapter", "docs", "document", "graph", "header", "home", "list", "manuscript", "search", "talk", "term", "terms"]);
    const out = join(root, "copied");
    const site = {};
    for (const [name, path] of Object.entries(SHIPPED)) {
      site[name] = `templates/my-${name}.jsx`;
      copyFileSync(path, join(root, site[name]));
    }
    await buildTemplates({ site, root }, out); // a file beside the original would not be found
    const all = Object.values(built(out)).join();
    for (const said of ["Narrow the list", "Lines and outlines"]) expect(all).toContain(said);
  });

  it("are each replaced alone, and refused by name when the site's file is missing", async () => {
    writeFileSync(join(root, "templates/browse.mdx"), 'import { useBrowse } from "mantle"\n\n# Only {useBrowse().kinds.length} kinds');
    const out = join(root, "own");
    await buildTemplates({ site: { browse: "templates/browse.mdx" }, root }, out);
    const all = Object.values(built(out)).join();
    expect([/Lines and outlines/, /Narrow the list/, /Only /].map((r) => r.test(all))).toEqual([false, true, true]);
    await expect(buildTemplates({ site: { search: "templates/nowhere.jsx" }, root }, out)).rejects.toThrow("the template templates/nowhere.jsx, which is no file");
  });
});
