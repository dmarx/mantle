// src/template-page.jsx
// A template shown in the browser (ADR-tmpy9oim), from the rows, passages and images the build found it
// reads (scripts/templates.mjs, which also names the templates). Loaded with the first page that is one,
// so a site's other pages carry no React.
import { useMemo } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Image, Link, Surface } from "./components/index.jsx";
import { templates } from "mantle:templates";

const found = (held, name, what) => {
  if (!(name in held)) throw new Error(`the page asks for the ${what} \`${name}\`, which it did not ask for when the site was built`);
  return held[name];
};

/**
 * What the components read here. `data` is the page's file, {term, rows, passages, images}; `base` is where
 * the images are. `show` is the page's own markdown pipeline (safe-html.js's `shower`), handed over so that
 * there is one, and one copy of it to download: `phrase` and `text` give HTML that is safe to set.
 */
export function browserSurface(data, { base, show }) {
  const Text = ({ children, inline }) => {
    const html = useMemo(() => (inline ? show.phrase(children) : show.text(children)), [children, inline]);
    return inline ? <span dangerouslySetInnerHTML={{ __html: html }} /> : <div className="text" dangerouslySetInnerHTML={{ __html: html }} />;
  };
  return {
    term: data.term,
    rows: (query) => found(data.rows, query, "query"),
    passage: (code) => found(data.passages, code, "passage"),
    doc: (code) => `#/doc/${encodeURIComponent(code)}`,
    href: show.link,
    image: (src) => new URL(found(data.images, src, "image").split("/").map(encodeURIComponent).join("/"), base).href,
    Text,
  };
}

/**
 * Show `template` in `node`; returns what takes it down again. The first render is done when this returns,
 * and throws what it threw. `node` is not in the page yet, so an effect that measures should observe its size.
 */
export async function mount(node, { template, data, base, show }) {
  const { default: Template } = await found(templates, template, "template")();
  const surface = browserSurface(data, { base, show });
  let first = true;
  let failed = null;
  const root = createRoot(node, { onUncaughtError: (error) => { if (first) failed = { error }; else reportError(error); } });
  flushSync(() => root.render(<Surface value={surface}><Template components={{ a: Link, img: Image }} /></Surface>));
  first = false;
  if (failed) { root.unmount(); throw failed.error; }
  return () => root.unmount();
}
