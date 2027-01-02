// scripts/check-templates.mjs
// Checks a site's templates before they are bundled (ADR-tmpda44v): the TypeScript checker reads them, plain .jsx as they
// are, against what "mantle" exports and what its hooks give (src/components/types.ts). So a name mantle doesn't have
// fails the build, with its line, rather than show a reader a blank.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { usedOf } from "./templates.mjs";

const MANTLE = fileURLToPath(new URL("..", import.meta.url));
const modules = (path) => join(MANTLE, "node_modules", path);

// The record's own names as types, in place of src/components/record.ts, which takes any.
export const recordTypes = (names) => `export type RecordName = ${names.map((n) => JSON.stringify(n)).join(" | ")};\nexport interface FieldValues { ${names.map((n) => `${JSON.stringify(n)}?: any;`).join(" ")} }\n`;

/**
 * Everything the checker says of `files`, by their absolute paths: [{file, line, code, text}]; `file` is null for what it
 * says of one from outside it. With `names`, the record's fields and relations, no other is one.
 */
export async function typeErrors(files, names = null) {
  if (!files.length) return [];
  mkdirSync(join(MANTLE, "build"), { recursive: true });
  const dir = mkdtempSync(join(MANTLE, "build/check-"));
  try {
    // Each is used as mantle uses it, by its default export.
    writeFileSync(join(dir, "used.ts"), files.map((f, i) => `import T${i} from ${JSON.stringify(f)};\nexport const t${i}: (props: any) => unknown = T${i};\n`).join(""));
    writeFileSync(join(dir, "files.d.ts"), 'declare module "*.css" { const text: string; export default text; }\ndeclare module "*.mdx" { const T: (props: any) => any; export default T; }\n');
    if (names) writeFileSync(join(dir, "record.ts"), recordTypes(names));
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
      compilerOptions: {
        allowJs: true, checkJs: true, noEmit: true, strict: false, skipLibCheck: true, allowImportingTsExtensions: true,
        jsx: "react-jsx", module: "esnext", moduleResolution: "bundler", target: "esnext", lib: ["esnext", "dom", "dom.iterable"], types: [],
        // One React, mantle's, whatever the repository has of its own, as the bundle has (templates.mjs).
        paths: { "mantle/record": [names ? "./record.ts" : join(MANTLE, "src/components/record.ts")], "mantle/pages/*": [join(MANTLE, "templates/*.jsx")], mantle: [join(MANTLE, "src/components/index.tsx")], react: [modules("@types/react")], "react/*": [modules("@types/react/*")] },
      },
      files: ["used.ts", "files.d.ts"],
    }));
    const said = await new Promise((done, fail) => execFile(process.execPath, [modules("typescript/bin/tsc"), "-p", dir, "--pretty", "false"], { cwd: dir, maxBuffer: 1 << 26 },
      (error, stdout, stderr) => (error && !/error TS/.test(stdout) ? fail(new Error(`the templates could not be checked: ${stderr || stdout || error.message}`)) : done(stdout))));
    // A complaint is a line, and lines under it indented.
    return said.split(/\n(?=\S)/).map((s) => s.match(/^(?:(.+?)\((\d+),\d+\): )?error TS(\d+): ([\s\S]*)/)).filter(Boolean).map(([, path, line, code, text]) => {
      const file = path && resolve(dir, path);
      return { file: file && !file.startsWith(dir) ? file : null, line: Number(line), code: Number(code), text: text.trim() };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// What the checker says of working JavaScript is mostly about types a writer of it never gave, so only a name that isn't
// there is a mistake here: a variable, an export, something mantle's own types, which are all interfaces, lack, a field
// or relation the record lacks, or an attribute as HTML spells it, which React leaves out or can't read.
const UNKNOWN_NAME = [2304, 2552];
const NO_EXPORT = [1192, 2305, 2613, 2614, 2724];
const OURS = new Set([...readFileSync(join(MANTLE, "src/components/types.ts"), "utf8").matchAll(/^export interface (\w+)/gm)].map((m) => m[1]).concat("FieldValues"));
const lacking = (text) => [...text.matchAll(/does not exist (?:on|in) type '([^\n]*)'/g)].some(([, type]) => type.match(/\w+/g)?.some((name) => OURS.has(name)));
const html = (text) => /Property '[a-z-]+' does not exist on type '(?:DetailedHTML|SVG)Props<[\s\S]*Did you mean '[a-z]+[A-Z]/.test(text);
const unknown = (text) => /Type '"[^"\n]*"' is not assignable to type '[^\n]*\bRecordName\b/.test(text);
export const isMistake = ({ code, text }) => UNKNOWN_NAME.includes(code) || NO_EXPORT.includes(code) || lacking(text) || html(text) || unknown(text);

/**
 * Refuses `templates`, files of the repository at `root`, that use a name there isn't. An .mdx one is left to MDX.
 * `own` are those in place of mantle's pages, by page. What such a page has is entries, so the fields they name are the
 * record's (`names`), where on a page of the record's own they are its queries' columns, which no one here knows.
 */
export async function checkTemplates(templates, root, { own = {}, names = null } = {}) {
  const files = (list) => [...new Set(list)].filter((t) => !t.endsWith(".mdx")).map((t) => resolve(root, t));
  const said = await Promise.all(names ? [typeErrors(files(templates)), typeErrors(files(Object.values(own)), names)] : [typeErrors(files([...templates, ...Object.values(own)]))]);
  // A file both import is checked twice.
  const wrong = [...new Map(said.flat().filter(isMistake).map((w) => [`${w.file}:${w.line}:${w.text}`, w])).values()];
  if (!wrong.length) return;
  const at = ({ file, line }) => {
    if (!file) return "";
    const path = relative(root, file);
    return `${path.startsWith("..") || isAbsolute(path) ? file : path}:${line}: `;
  };
  throw new Error(`the templates use names that aren't there (// @ts-ignore above a line leaves it out):\n${wrong.map((w) => `  ${at(w)}${w.text.replaceAll(`${resolve(root)}/`, "")}`).join("\n")}\nThe guide to templates: https://dmarx.github.io/mantle/#/doc/DOC-002`);
}

// What is read when the site is built, which is for the record's own pages and files.
const READ = { useRows: "useRows()", Passage: "<Passage>", Composition: "<Composition>", Image: "<Image>" };

/** Refuses the record's template for a page every site has, `own` {list: PATH}, that shows what such a page can't read. */
export async function checkPages(own, root) {
  for (const path of Object.values(own)) {
    const wrong = (await usedOf(path, root, Object.keys(READ))).map((name) => READ[name]);
    if (wrong.length) throw new Error(`${path}, or a file it imports, uses ${wrong.join(" and ")}, which ${wrong.length > 1 ? "are" : "is"} for a page or a file of your own (views.yaml \`pages\` and \`files\`): a page every site has shows only what its hook gives. Make a page of your own, and link to it.`);
  }
}
