// tests/check-templates.test.js
// A template is checked before it is bundled (scripts/check-templates.mjs): a name that isn't there stops the build with
// its line, and working JavaScript is left alone. And mantle keeps the contract it checks by: src/components/types.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPages, checkTemplates, typeErrors } from "../scripts/check-templates.mjs";
import { SHIPPED } from "../scripts/templates.mjs";

let root;
beforeAll(() => { root = mkdtempSync(join(tmpdir(), "mantle-check-")); mkdirSync(join(root, "templates")); });
afterAll(() => rmSync(root, { recursive: true, force: true }));
const NAMES = ["code", "extends", "status", "title", "warrant"];
const check = (source, name = "templates/mine.jsx") => { writeFileSync(join(root, name), source); return checkTemplates([name], root); };
/** The shipped template `name` with one thing changed. */
const changed = (name, from, to) => {
  const source = readFileSync(SHIPPED[name], "utf8");
  expect(source.split(from).length, from).toBe(2);
  return check(source.replace(from, () => to));
};

describe("a name that isn't there stops the build", () => {
  it.each([
    ["a name from a hook", "document", "const { similar } = useEntry();", "const { similer } = useEntry();", /^ {2}templates\/mine\.jsx:\d+: Property 'similer' does not exist on type 'DocumentEntry'/m],
    ["a property of something in a list", "document", "{c.title}</a>", "{c.titel}</a>", /'titel' does not exist on type 'Citation'\. Did you mean 'title'/],
    ["a property in Browse", "browse", ">{k.n}</span>", ">{k.count}</span>", /'count' does not exist on type 'BrowseKind'/],
    ["a property in the header", "header", "{l.label}</a>", "{l.lable}</a>", /'lable' does not exist on type 'HeaderLink'/],
    ["a component there is none of", "document", "<Explore />", "<Explored />", /Cannot find name 'Explored'\. Did you mean 'Explore'/],
    ["an import mantle has none of", "term", "import { Body,", "import { Bodie, Body,", /no exported member 'Bodie'/],
    ["an attribute one of mantle's components doesn't take", "document", "<Relations />", "<Relations olny=\"extends\" />", /'olny' does not exist/],
    ["what only mantle's own code uses", "document", "const { similar } = useEntry();", "const { similar, draw } = useEntry();", /'draw' does not exist/],
  ])("%s", (_, name, from, to, said) => expect(changed(name, from, to)).rejects.toThrow(said));

  it.each([['<h1 class="a" />', "className"], ['<button onclick="x()" />', "onClick"], ['<label for="a" />', "htmlFor"], ['<svg stroke-width="2" class="a" />', "className"]])("an attribute as HTML spells it: %s", (tag, name) =>
    expect(check(`export default () => ${tag};`)).rejects.toThrow(`Did you mean '${name}'`));

  it("a template with no default export", () => expect(check("export const Mine = () => null;")).rejects.toThrow("has no default export"));

  it("in a file a template imports, too", async () => {
    writeFileSync(join(root, "templates/part.jsx"), 'import { useList } from "mantle";\nexport const Part = () => useList().totle;\n');
    await expect(check('import { Part } from "./part.jsx";\nexport default () => <Part />;\n')).rejects.toThrow("templates/part.jsx:2: Property 'totle'");
  });
});

describe("the record's own names, in a copy of one of mantle's pages", () => {
  const own = (source) => { writeFileSync(join(root, "templates/mine.jsx"), source); return checkTemplates([], root, { own: { list: "templates/mine.jsx" }, names: NAMES }); };
  it.each([
    ["a field", 'import { Field } from "mantle";\nexport default () => <Field name="statsu" />;', /mine\.jsx:2: Type '"statsu"'.*Did you mean '"status"'/],
    ["a relation, in a list of them", 'import { Relations } from "mantle";\nexport default () => <Relations except={["extends", "nope"]} />;', /'"nope"' is not assignable/],
    ["a value", 'import { useList } from "mantle";\nexport default () => useList().rows.map((r) => r.values.warant);', /'warant' does not exist on type 'FieldValues'. Did you mean 'warrant'/],
  ])("stop the build where the record lacks them: %s", (_, source, said) => expect(own(source)).rejects.toThrow(said));

  it("are let be where it has them, or where only the page can know", () => own(`import { Field, Relations, useEntry, useList } from "mantle";
export default () => <><Field name="status" /><Relations only="extends" />{useEntry().values.warrant}{useList().columns.map((c) => <Field key={c.name} name={c.name} />)}</>;`).then(() => {}));

  it("are not asked of a page of the record's own, whose fields are its queries' columns", () => check('import { Entry, Field, useRows } from "mantle";\nexport default () => <Entry of={useRows("q")[0]}><Field name="n" /></Entry>;').then(() => {}));
});

describe("what a page every site has can't read", () => {
  const own = (source, part = "") => { writeFileSync(join(root, "templates/part.jsx"), part); writeFileSync(join(root, "templates/mine.jsx"), source); return checkPages({ document: "templates/mine.jsx" }, root); };

  const PART = 'import { Title, useRows } from "mantle";\nexport const Rows = () => useRows("q").length;\nexport const Name = () => <Title />;\n';

  it("stops the build, used there or in what it uses of another file", async () => {
    await expect(own('import { Image, Passage as P } from "mantle";\nexport default () => <><P code="A" /><Image src="a.png" /></>;')).rejects.toThrow("templates/mine.jsx, or a file it imports, uses <Passage> and <Image>, which are for a page or a file of your own");
    await expect(own('import { Rows } from "./part.jsx";\nexport default () => <Rows />;', PART)).rejects.toThrow("uses useRows(), which is for");
  });

  it("stops the build for a page laid out from a passage, too", () => expect(own('import { Composition } from "mantle";\nexport default () => <Composition root="SEC-1" />;')).rejects.toThrow("uses <Composition>, which is for a page or a file of your own"));

  it("is let be in a file shared with a page of the record's own, where this one doesn't use it", () => own('import { Name } from "./part.jsx";\nexport default () => <Name />;', PART).then(() => {}));
});

it("takes any element's attributes on the components that take `as`", () => check(`import { Entries, Field, Title } from "mantle";
export default () => <><Entries as="ol" start={5} of={[]} /><Title as="a" href="x" target="_blank" /><Field name="n" as="td" colSpan={2} data-n="1" aria-label="n" /></>;`).then(() => {}));

it("leaves working JavaScript alone, whatever its types", () => check(`import { useRef, useState } from "react";
import { Entry, useRow } from "mantle";
import css from "./mine.css";
const STYLE = { position: "absolute" };
const N = () => useRow().anything;
const Part = ({ a, b }) => <i style={STYLE}>{a}{b}</i>;
const sum = (from) => from.reduce((n, x) => n + x, "");
export default function Mine() {
  const box = useRef(null);
  const [state] = useState({});
  const open = {};
  // @ts-ignore
  open.later = lateGlobal;
  open.late = document.querySelector("input")?.value + document.querySelector(".x")?.value;
  return <div ref={box} onClick={() => box.current.focus()}><style>{css}</style><Part a="1" c={state.late} /><Entry of={{ anything: 1 }}><N /></Entry>{sum([1])}</div>;
}`).then(() => {}));

describe("mantle keeps the contract", () => {
  it("in the templates it ships, with nothing at all said of them", async () => expect((await typeErrors(Object.values(SHIPPED))).map(({ file, line, text }) => `${file}:${line}: ${text}`)).toEqual([]));

  it("in what each page is given", () => {
    const at = fileURLToPath(new URL("..", import.meta.url));
    let said = "";
    try { execFileSync(process.execPath, [join(at, "node_modules/typescript/bin/tsc"), "-p", at, "--pretty", "false"], { encoding: "utf8" }); } catch (error) { said = error.stdout; }
    expect(said).toBe("");
  });
});
