// tests/dev.test.js
// What `npm run dev` does about a saved file (scripts/dev-plan.mjs), and what it shows of a build that failed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { plan, reason } from "../scripts/dev-plan.mjs";
import { buildTemplates, filesOf } from "../scripts/templates.mjs";
import { existsSync } from "node:fs";

describe("a saved file", () => {
  const uses = { newest: new Set(["templates/newest.jsx", "templates/part.jsx"]), other: new Set(["templates/other.mdx"]) };

  it("of a template has it bundled again, and the pages that use it laid out again", () => {
    expect(plan(["templates/document.jsx"], { uses })).toEqual({ pages: [] });
    expect(plan(["templates/part.jsx", "templates/newest.css"], { uses })).toEqual({ pages: ["newest"] });
  });

  it("has every page laid out again after a build that failed, which may not know what they use", () => {
    expect(plan(["templates/new.jsx"], { uses, failed: true })).toEqual({ pages: ["newest", "other"] });
  });

  it("of the record has the whole site made again", () => {
    for (const p of ["views.yaml", "record/decisions.d/ADR-001.md", "static/a.png"]) expect(plan([p, "templates/part.jsx"], { uses })).toEqual({ site: true });
  });

  it("that no site is made of does nothing", () => {
    expect(plan(["setup.py", ".git/index", "node_modules/a/b.js", "jsconfig.json", "record/.#draft.md"], { uses })).toBe(null);
  });
});

it("a build that failed says why, not where in mantle", () => {
  expect(reason("file:///m/publish.mjs:190\n      try {\n      ^\n\nError: the query `q`, read by templates/a.jsx: no such table\n    at rows (file:///m/publish.mjs:190:60)\n\nNode.js v22.0.0\n")).toBe("the query `q`, read by templates/a.jsx: no such table");
  expect(reason("Error: a\n    at b (c:1)\nNode.js v22.0.0")).toBe("a");
  expect(reason("2027-01-02 | INFO     | x - y\nTraceback (most recent call last):\n  File \"a.py\", line 1, in b\n    c()\nValueError: templates: `footer` is not a page")).toBe("templates: `footer` is not a page");
  expect(reason("the templates use names that aren't there:\n  a.jsx:1: Cannot find name 'X'")).toBe("the templates use names that aren't there:\n  a.jsx:1: Cannot find name 'X'");
  expect(reason("")).toContain("said nothing");
});

describe("a template's files", () => {
  let root;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "mantle-dev-")); mkdirSync(join(root, "templates"));
    writeFileSync(join(root, "templates/part.jsx"), 'import css from "./part.css";\nexport const Part = () => <style>{css}</style>;');
    writeFileSync(join(root, "templates/part.css"), "a{}");
    writeFileSync(join(root, "templates/page.jsx"), 'import { Title } from "mantle";\nimport { Part } from "./part.jsx";\nexport default () => <><Part /><Title /></>;');
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("are those of the repository it is made of", async () => expect([...await filesOf("templates/page.jsx", root)].sort()).toEqual(["templates/page.jsx", "templates/part.css", "templates/part.jsx"]));

  it("leave the site as it was when one doesn't compile", async () => {
    const out = join(root, "out"); mkdirSync(out); writeFileSync(join(out, "templates.js"), "old");
    writeFileSync(join(root, "templates/bad.jsx"), "export default () => <p>;");
    await expect(buildTemplates({ site: { list: "templates/bad.jsx" }, root }, out)).rejects.toThrow("bad.jsx");
    expect(existsSync(join(out, "templates.js"))).toBe(true);
  });
});
