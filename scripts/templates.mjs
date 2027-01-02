// scripts/templates.mjs
// The pages and files that are templates (ADR-tmpy9oim): `.mdx` or `.jsx` files of the record's repository,
// compiled with esbuild and MDX's own plugin. Once for the build, which renders each to find what it reads
// and to write it as markdown, and once for the browser (buildTemplates). A template is code, and the build
// runs it: build only a repository you would run a script of.
import { build } from "esbuild";
import mdx from "@mdx-js/esbuild";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, extname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import rehypeParse from "rehype-parse";
import rehypeRemark from "rehype-remark";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";

const MANTLE = fileURLToPath(new URL("..", import.meta.url));

/** `value`, where asking for a field it lacks is an error: a misspelled one would show as nothing. */
const strict = (value, name) => value && new Proxy(value, { get(target, key) {
  if (typeof key === "string" && key !== "toJSON" && !(key in target)) throw new Error(`\`${name}.${key}\` is no field of ${name}, which has ${Object.keys(target).join(", ")}`);
  return target[key];
} });

/** Every template a publication names, each once. */
export const templatesOf = (publication) =>
  [...new Set([...(publication.pages ?? []), ...(publication.files ?? [])].map((x) => x.template).filter(Boolean))];

/** The templates mantle ships, one per page every site has (ADR-tmpu7xfp): {search: "/…/templates/search.jsx", …}. */
export const SHIPPED = Object.fromEntries(readdirSync(join(MANTLE, "templates")).map((f) => [basename(f, extname(f)), join(MANTLE, "templates", f)]));

// `mantle:templates`: each template by its path.
const named = (templates, root, how) => ({
  name: "mantle-templates",
  setup(b) {
    b.onResolve({ filter: /^mantle:templates$/ }, () => ({ path: "templates", namespace: "mantle" }));
    b.onLoad({ filter: /.*/, namespace: "mantle" }, () => ({ contents: how(templates.map((t) => [t, resolve(root, t)])), resolveDir: MANTLE }));
  },
});

// `mantle/pages/NAME`: the template mantle ships for a page, for one of a site's own to show, or to take a part of.
const pagesOf = { name: "mantle-pages", setup(b) { b.onResolve({ filter: /^mantle\/pages\// }, ({ path }) => {
  const name = path.slice("mantle/pages/".length);
  return SHIPPED[name] ? { path: SHIPPED[name] } : { errors: [{ text: `mantle has no page ${name}; it has ${Object.keys(SHIPPED).join(", ")}` }] };
}); } };

function options(templates, root, how) {
  for (const t of templates) if (!existsSync(join(root, t))) throw new Error(`views.yaml names the template ${t}, which is no file of the repository`);
  return {
    absWorkingDir: MANTLE, bundle: true, format: "esm", jsx: "automatic", logLevel: "error",
    tsconfigRaw: {}, // a tsconfig.json of the repository is about its own code, and would change how JSX is read here
    // One React, mantle's, whatever the repository has of its own.
    alias: { mantle: join(MANTLE, "src/components/index.tsx"), react: join(MANTLE, "node_modules/react"), "react-dom": join(MANTLE, "node_modules/react-dom") },
    nodePaths: [join(MANTLE, "node_modules")],
    loader: { ".css": "text" }, // a style sheet a component imports is its text, to put in a <style>
    plugins: [pagesOf, named(templates, root, how), mdx({ remarkPlugins: [remarkGfm] })],
  };
}

/** The repository's own files that the template at `path` is made of, by their paths from `root`. */
export async function filesOf(path, root) {
  const { metafile } = await build({ ...options([], root, () => ""), external: ["react", "react/*", "react-dom"], entryPoints: [resolve(root, path)], write: false, metafile: true, outdir: "build" });
  return new Set(Object.keys(metafile.inputs).map((f) => relative(root, resolve(MANTLE, f))).filter((f) => !f.startsWith("..")));
}

/** Which of `names`, exports of `"mantle"`, the template at `path` uses, itself or in what it uses of the files it imports. */
export async function usedOf(path, root, names) {
  const { alias, plugins, ...how } = options([], root, () => "");
  // Each of them is a word of its own here, and a bundle keeps only what is used.
  const marked = { name: "marked", setup(b) {
    b.onResolve({ filter: /^mantle$/ }, () => ({ path: "mantle", namespace: "marked" }));
    b.onLoad({ filter: /.*/, namespace: "marked" }, () => ({ resolveDir: MANTLE, contents:
      `export * from ${JSON.stringify(alias.mantle)};\n${names.map((n) => `export const ${n} = ${JSON.stringify(`mantle:${n}`)};`).join("\n")}` }));
  } };
  const { outputFiles } = await build({ ...how, plugins: [marked, ...plugins], external: ["react", "react/*", "react-dom"], entryPoints: [resolve(root, path)], write: false, outdir: "build" });
  return names.filter((n) => outputFiles[0].text.includes(`"mantle:${n}"`));
}

/**
 * The templates for the browser, into `outdir`: templates.js, and a file for each, fetched when it is first shown.
 * `templates` are those pages name; `site` is the repository's own for pages every site has, {search: PATH},
 * and the rest are mantle's, less those `without` names.
 */
export async function buildTemplates({ templates = [], site = {}, without = [], root = null }, outdir) {
  const later = (named) => named.map(([name, path]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(path)})`).join(", ");
  const pages = Object.entries(SHIPPED).filter(([name]) => !without.includes(name)).map(([name, path]) => [name, site[name] ? resolve(root, site[name]) : path]);
  const { outputFiles } = await build({
    ...options([...templates, ...Object.values(site)], root, () => `export const templates = {${later(templates.map((t) => [t, resolve(root, t)]))}};
export const site = {${later(pages)}};`),
    entryPoints: { templates: join(MANTLE, "src/template-page.jsx") }, outdir, splitting: true, minify: true, write: false,
    define: { "process.env.NODE_ENV": '"production"' },
  });
  // Only once there are new ones, so that a template that doesn't compile leaves the site as it was.
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });
  for (const { path, contents } of outputFiles) writeFileSync(join(outdir, basename(path)), contents);
}

/** `templates` compiled for the build, with what makes HTML of them (src/template-html.jsx). */
async function compiled(templates, root) {
  // Under mantle's build/, so the React it leaves out is found in mantle's node_modules.
  mkdirSync(join(MANTLE, "build"), { recursive: true });
  const dir = mkdtempSync(join(MANTLE, "build/templates-"));
  try {
    const shared = options(templates, root, (all) => `${all.map(([, path], i) => `import T${i} from ${JSON.stringify(path)};`).join("\n")}
export const templates = {${all.map(([t], i) => `${JSON.stringify(t)}: T${i}`).join(", ")}};`);
    await build({ ...shared, alias: { mantle: shared.alias.mantle }, platform: "node", external: ["react", "react-dom", "react/*", "react-dom/*"],
      stdin: { contents: `export { templates } from "mantle:templates"; export * from "./src/template-html.jsx";`, resolveDir: MANTLE },
      outfile: join(dir, "templates.mjs") });
    return await import(pathToFileURL(join(dir, "templates.mjs")).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
// An error in a template names it.
const naming = (template, make) => {
  try { return make(); } catch (error) {
    throw error.message.includes(template) ? error : new Error(`${template}: ${error.message}`, { cause: error });
  }
};

/** Each template as a function of a surface, giving HTML; null when there are none. */
export async function loadTemplates(publication, root) {
  const names = templatesOf(publication);
  if (!names.length) return null;
  const { templates, toHtml } = await compiled(names, root);
  return (template, surface) => naming(template, () => toHtml(templates[template], { ...surface, term: strict(surface.term, "term") }));
}

/** The header of `site` (src/core/header.js) as HTML: from mantle's template, or the one at `own` in the record's repository. */
export async function headerHtml(site, own, root) {
  const [name, from] = own ? [own, root] : ["templates/header.jsx", MANTLE];
  const { templates, toHeader } = await compiled([name], from);
  return naming(name, () => toHeader(templates[name], site));
}

// Text already in markdown goes through as it is written, never parsed and written again.
// A phrase needs a type these tools know belongs inside a paragraph, and do not merge with the text beside it.
const PHRASE = "mdxTextExpression";
const phrase = (_state, node) => ({ type: PHRASE, value: String(node.properties.value) });
const block = (_state, node) => ({ type: "mantleBlock", value: String(node.properties.value) });
const markdown = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark, { handlers: { "mantle-text": phrase, "mantle-block": block } })
  .use(remarkGfm, { tablePipeAlign: false })
  .use(remarkStringify, { bullet: "-", handlers: { mantleBlock: (node) => node.value, [PHRASE]: (node) => node.value } });

/** A template's HTML as markdown. */
export const toMarkdown = (html) => String(markdown.processSync(html));

const Text = (linked) => ({ children, inline, linked: done }) =>
  createElement(inline ? "mantle-text" : "mantle-block", { value: done ? children : linked(children) }, "…"); // with something in it: the spaces around an empty element are dropped

/**
 * The build's surface, and a record of what was read from it: `read` is the page's file for the browser.
 * `source` is scripts/publish.mjs's: {rows, entry, link, linked}, for the page or the file being written.
 */
export function buildSurface({ template, term, source }) {
  // A vocabulary's term has only some of what `Term` lists (src/components/types.ts), and a template may ask for any of it.
  const read = { term: term ? { code: null, index: undefined, definition: undefined, ...term } : null, rows: {}, passages: {}, compositions: {}, images: {} };
  const from = (target) => source.linked(`[](${target})`, template).slice(3, -1);
  const surface = {
    term: read.term,
    rows(query) { return (read.rows[query] ??= source.rows(query)); },
    passage(code) {
      const p = source.passage(code);
      if (!p) throw new Error(`${template} shows the passage ${code}, which is no document here`);
      return (read.passages[code] ??= p);
    },
    composition(root) { return (read.compositions[root] ??= source.composition(root)); },
    doc: source.doc,
    href: (target) => ({ href: from(target) }),
    image(src) {
      if (/^(?:[a-z][\w+.-]*:|\/)/i.test(src)) throw new Error(`${template} shows the image ${src}; an image is a file of the repository, by its path from the template`);
      const path = posix.normalize(posix.join(posix.dirname(template), src));
      if (path.startsWith("..")) throw new Error(`${template} shows the image ${src}, which is outside the repository`);
      read.images[src] = path;
      return from(src);
    },
    Text: Text((text) => source.linked(text)),
  };
  return { surface, read };
}
