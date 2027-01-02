// tests/guide.test.js
// The guide to changing a page (record/docs.d/DOC-002.md) keeps up with what it describes: every name "mantle" gives a
// template, every page mantle ships, and examples the build would take.
import { expect, it } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as mantle from "../src/components/index.tsx";
import { checkTemplates } from "../scripts/check-templates.mjs";
import { SHIPPED } from "../scripts/templates.mjs";

const GUIDE = readFileSync("record/docs.d/DOC-002.md", "utf8");
const ADDRESS = "https://dmarx.github.io/mantle/#/doc/DOC-002";
const code = [...GUIDE.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).join("\n");

it("names everything a template can import from mantle", () => {
  const missing = Object.keys(mantle).filter((name) => !new RegExp(name.startsWith("use") ? `\\b${name}\\(` : `<${name}\\b`).test(code));
  expect(missing).toEqual([]);
});

it("lists every page mantle ships, whose file leads to it", () => {
  const listed = [...GUIDE.matchAll(/^\| \[`(\w+)`\]\(\.\.\/\.\.\/templates\/\1\.jsx\)/gm)].map((m) => m[1]);
  expect(listed.sort()).toEqual(Object.keys(SHIPPED).sort());
  expect(Object.entries(SHIPPED).filter(([, path]) => !readFileSync(path, "utf8").includes(ADDRESS))).toEqual([]);
});

it("has examples the build takes", async () => {
  const root = mkdtempSync(join(tmpdir(), "mantle-guide-"));
  try {
    mkdirSync(join(root, "templates"));
    const pages = [...GUIDE.matchAll(/^ *```jsx\n([\s\S]*?)^ *```/gm)].map((m) => m[1]).filter((b) => b.includes("export default"));
    expect(pages.length).toBe(6);
    const files = pages.map((page, i) => { const file = `templates/${i}.jsx`; writeFileSync(join(root, file), page); return file; });
    await checkTemplates(files, root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it("names the sections of an entry's page", async () => {
  const sections = [...readFileSync(SHIPPED.document, "utf8").matchAll(/^export function (\w+)/gm)].map((m) => m[1]);
  expect(sections.filter((name) => !GUIDE.includes(`\`${name}\``))).toEqual([]);
  expect(sections.length).toBe(5);
});
