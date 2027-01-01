// src/browser-surface.jsx
// What the components of "mantle" read in the browser (src/components/index.jsx).
import { useMemo } from "react";

export const found = (held, name, what) => {
  if (!(name in held)) throw new Error(`the page asks for the ${what} \`${name}\`, which it did not ask for when the site was built`);
  return held[name];
};

/**
 * `data` is the page's file, {term, rows, passages, images}; `base` is where the images are. `show` is the
 * page's own markdown pipeline (safe-html.js's `shower`), handed over so that there is one, and one copy of it
 * to download: `phrase` and `text` give HTML that is safe to set.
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
