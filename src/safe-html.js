// src/safe-html.js
// Markdown as nodes safe to show: every body on the site, with the HTML that formats it and the
// images of its repository (ADR-031). core/markdown.js leaves those in its output and escapes any
// other tag; DOMPurify is what makes the result safe, dropping what runs, restyles or asks for
// input. Links and images are then read from where the text is in the repository.
import DOMPurify from "dompurify";
import { atSource, renderField, renderMarkdown } from "./core/markdown.js";

const EXTERNAL = /^(?:https?:|mailto:)/i;
// A name or an id would answer to the page's own scripts; a form would ask a reader for something.
const RULES = { USE_PROFILES: { html: true }, ADD_ATTR: ["target"], RETURN_DOM_FRAGMENT: true,
  FORBID_TAGS: ["style", "form", "input", "button", "select", "textarea", "video", "audio", "source", "picture"],
  FORBID_ATTR: ["style", "id", "name", "srcset", "background", "poster"], KEEP_CONTENT: true };

/** A heading's anchor as GitHub spells it, for a README's links to its own sections. */
export const slugOf = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

/** The attributes of a link to `href`, written in the file `at` ({path, url}, null when its repository shows none). */
export function linkAttributes(href, at) {
  if (href.startsWith("#/")) return { href }; // one of the site's routes
  // A section of the same text (followAnchors): the address stays the page's.
  if (href.startsWith("#")) return { href: window.location.hash || "#/", "data-anchor": decodeURIComponent(href.slice(1)) };
  const to = EXTERNAL.test(href) ? href : at && atSource(href, at);
  return to ? { href: to, rel: "noopener", target: "_blank" } : {};
}

/**
 * `text`, kept at `path` in the repository, as a fragment. `source` is where the repository shows a file
 * (views.yaml `repository`; null when it has nowhere), and `images` the ones published, under `base`.
 */
export function safeFragment(text, schemes, { path, source, images = [], base }) {
  const at = source ? { path, url: source } : null;
  const fragment = DOMPurify.sanitize(renderMarkdown(text, schemes, at, { html: true }), RULES);
  const doc = fragment.ownerDocument;
  for (const a of fragment.querySelectorAll("a[href]")) {
    const to = linkAttributes(a.getAttribute("href"), at);
    a.removeAttribute("href");
    for (const [name, value] of Object.entries(to)) a.setAttribute(name, value);
  }
  for (const img of fragment.querySelectorAll("img")) {
    const src = img.getAttribute("src") ?? "";
    // Read as a link is, from the file's folder, then looked for among those published.
    const file = EXTERNAL.test(src) || src.startsWith("data:") ? null : atSource(src.split(/[?#]/)[0], { path, url: "" });
    const found = file === null ? undefined : images.find((i) => i === decodeURIComponent(file));
    if (found) {
      img.setAttribute("src", new URL(found.split("/").map(encodeURIComponent).join("/"), base).href);
      continue;
    }
    // A picture somewhere else is named, not fetched: a visit here is not that site's to know of.
    const span = doc.createElement("span");
    span.className = "unpublished";
    span.title = `not published here: ${src}`;
    span.textContent = img.getAttribute("alt") ?? "";
    img.replaceWith(span);
  }
  return fragment;
}

/** Put `text`, kept at `path` in the repository, into `article` as the page shows a body; returns `article`. */
export function showMarkdown(article, text, manifest, dataURL, path, source = manifest.repository?.source ?? null) {
  article.append(safeFragment(text, manifest.schemes, { path, source, images: manifest.images, base: new URL("images/", dataURL) }));
  followAnchors(article);
  return article;
}

/**
 * This pipeline for a template kept at `path` (template-page.jsx): a `phrase` and a `text` as HTML, and the
 * attributes of a `link` the template writes. A text's own links are already from the repository's root.
 */
export function shower(path, manifest, base) {
  const { schemes, images } = manifest;
  const source = manifest.repository?.source ?? null;
  return {
    phrase: (text) => renderField(text, schemes),
    text(text) {
      const div = document.createElement("div");
      div.append(safeFragment(text, schemes, { path: "", source, images, base }));
      return div.innerHTML;
    },
    link: (href) => linkAttributes(href, source ? { path, url: source } : null),
  };
}

/** Make the links to `article`'s own sections go to them; the address stays the page's. */
export function followAnchors(article) {
  article.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-anchor]");
    if (!a) return;
    e.preventDefault();
    const to = [...article.querySelectorAll("h1, h2, h3, h4, h5, h6")].find((h) => slugOf(h.textContent) === a.dataset.anchor);
    to?.scrollIntoView();
  });
}
