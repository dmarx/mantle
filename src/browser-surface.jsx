// src/browser-surface.jsx
// What the components of "mantle" read in the browser (src/components/index.tsx).
import { useMemo } from "react";

export const found = (held, name, what) => {
  if (!(name in held)) throw new Error(`the page asks for the ${what} \`${name}\`, which it did not ask for when the site was built`);
  return held[name];
};

/**
 * `data` is the page's file, {term, rows, passages, compositions, images}, or null for a page every site has, which has none; `base` is where the images are. `show` is the
 * page's own markdown pipeline (safe-html.js's `shower`), handed over so that there is one, and one copy of it
 * to download: `phrase` and `text` give HTML that is safe to set.
 */
export function browserSurface(data, { base, show }) {
  const Text = ({ children, inline }) => {
    const html = useMemo(() => (inline ? show.phrase(children) : show.text(children)), [children, inline]);
    return inline ? <span dangerouslySetInnerHTML={{ __html: html }} /> : <div className="text" dangerouslySetInnerHTML={{ __html: html }} />;
  };
  if (!data) data = { term: null };
  const held = (kind, name, what, asked) => {
    if (!data[kind]) throw new Error(`${asked} is for a page or a file of the record's own (views.yaml \`pages\` and \`files\`), whose ${what} is read when the site is built; a page every site has can't show one`);
    return found(data[kind], name, what);
  };
  return {
    term: data.term,
    rows: (query) => held("rows", query, "query", `useRows("${query}")`),
    passage: (code) => held("passages", code, "passage", `<Passage code="${code}" />`),
    composition: (root) => held("compositions", root, "composition", `<Composition root="${root}" />`),
    doc: (code) => `#/doc/${encodeURIComponent(code)}`,
    href: show.link,
    image: (src) => new URL(held("images", src, "image", `<Image src="${src}" />`).split("/").map(encodeURIComponent).join("/"), base).href,
    Text,
  };
}
