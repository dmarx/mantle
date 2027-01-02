// scripts/templates.mjs
// The pages and files that are templates (ADR-tmpy9oim): `.mdx` or `.jsx` files of the record's repository,
// compiled with esbuild and MDX's own plugin. Once for the build, which renders each to find what it reads
// and to write it as markdown, and once for the browser (buildTemplates). A template is code, and the build
// runs it: build only a repository you would run a script of.
import { build } from "esbuild";
import mdx from "@mdx-js/esbuild";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { basename, extname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createElement } from "react";
import { findAndReplace } from "mdast-util-find-and-replace";
import rehypeParse from "rehype-parse";
import rehypeRemark from "rehype-remark";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";

const MANTLE = fileURLToPath(new URL("..", import.meta.url));

// A bare code in a template's prose is a link, as it is in the record's: ADR-001 is <Doc code="ADR-001" />.
// Only the record's own `schemes` are codes: ISO-8601 is not one.
const codes = ({ schemes }) => (tree) => schemes.length ? findAndReplace(tree, [new RegExp(`\\b(?:${schemes.join("|")})-\\d+\\b`, "g"), (code) =>
  ({ type: "mdxJsxTextElement", name: "Doc", attributes: [{ type: "mdxJsxAttribute", name: "code", value: code }], children: [] })], { ignore: ["link"] }) : undefined;

/** `value`, where asking for a field it lacks is an error: a misspelled one would show as nothing. */
const strict = (value, name) => value && new Proxy(value, { get(target, key) {
  if (typeof key === "string" && !(key in target)) throw new Error(`\`${name}.${key}\` is no field of ${name}, which has ${Object.keys(target).join(", ")}`);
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

function options(templates, root, schemes, how) {
  for (const t of templates) if (!existsSync(join(root, t))) throw new Error(`views.yaml names the template ${t}, which is no file of the repository`);
  return {
    absWorkingDir: MANTLE, bundle: true, format: "esm", jsx: "automatic", logLevel: "error",
    // One React, mantle's, whatever the repository has of its own.
    alias: { mantle: join(MANTLE, "src/components/index.jsx"), react: join(MANTLE, "node_modules/react"), "react-dom": join(MANTLE, "node_modules/react-dom") },
    nodePaths: [join(MANTLE, "node_modules")],
    loader: { ".css": "text" }, // a style sheet a component imports is its text, to put in a <style>
    plugins: [named(templates, root, how), mdx({ remarkPlugins: [remarkGfm, [codes, { schemes }]], providerImportSource: "mantle" })],
  };
}

/**
 * The templates for the browser, into `outdir`: templates.js, and a file for each, fetched when it is first shown.
 * `templates` are those pages name; `site` is the repository's own for pages every site has, {search: PATH},
 * and the rest are mantle's, less those `without` names.
 */
export async function buildTemplates({ templates = [], site = {}, without = [], root = null, schemes = [] }, outdir) {
  rmSync(outdir, { recursive: true, force: true });
  const later = (named) => named.map(([name, path]) => `${JSON.stringify(name)}: () => import(${JSON.stringify(path)})`).join(", ");
  const pages = Object.entries(SHIPPED).filter(([name]) => !without.includes(name)).map(([name, path]) => [name, site[name] ? resolve(root, site[name]) : path]);
  await build({
    ...options([...templates, ...Object.values(site)], root, schemes, () => `export const templates = {${later(templates.map((t) => [t, resolve(root, t)]))}};
export const site = {${later(pages)}};`),
    entryPoints: { templates: join(MANTLE, "src/template-page.jsx") }, outdir, splitting: true, minify: true,
    define: { "process.env.NODE_ENV": '"production"' },
  });
}

/** Each template as a function of a surface, giving HTML; null when there are none. */
export async function loadTemplates(publication, root, schemes = []) {
  const templates = templatesOf(publication);
  if (!templates.length) return null;
  // Under mantle's build/, so the React it leaves out is found in mantle's node_modules.
  mkdirSync(join(MANTLE, "build"), { recursive: true });
  const dir = mkdtempSync(join(MANTLE, "build/templates-"));
  try {
    const shared = options(templates, root, schemes, (all) => `${all.map(([, path], i) => `import T${i} from ${JSON.stringify(path)};`).join("\n")}
export const templates = {${all.map(([t], i) => `${JSON.stringify(t)}: T${i}`).join(", ")}};`);
    await build({ ...shared, alias: { mantle: shared.alias.mantle }, platform: "node", external: ["react", "react-dom", "react/*", "react-dom/*"],
      stdin: { contents: `export { templates } from "mantle:templates"; export { toHtml } from "./src/template-html.jsx";`, resolveDir: MANTLE },
      outfile: join(dir, "templates.mjs") });
    const { templates: compiled, toHtml } = await import(pathToFileURL(join(dir, "templates.mjs")).href);
    return (template, surface) => {
      try { return toHtml(compiled[template], { ...surface, term: strict(surface.term, "term") }); } catch (error) {
        throw error.message.includes(template) ? error : new Error(`${template}: ${error.message}`, { cause: error });
      }
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
  const read = { term: term ?? null, rows: {}, passages: {}, images: {} };
  const from = (target) => source.linked(`[](${target})`, template).slice(3, -1);
  const surface = {
    term: read.term,
    rows(query) { return (read.rows[query] ??= source.rows(query)); },
    passage(code) {
      const p = source.passage(code);
      if (!p) throw new Error(`${template} shows the passage ${code}, which is no document here`);
      return (read.passages[code] ??= p);
    },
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
