// src/safe-html.js
// Markdown that may hold HTML, as nodes safe to show: the front page, a README written for
// GitHub, whose centred logo and title are HTML (ADR-031). Everything else mantle shows keeps
// its HTML escaped (core/markdown.js). DOMPurify drops what runs or restyles; what is left has
// its links and images read from where the file is in the repository.
import DOMPurify from "dompurify";
import { atSource, renderMarkdown } from "./core/markdown.js";

const EXTERNAL = /^(?:https?:|mailto:)/i;
// A name or an id would answer to the page's own scripts; a form would ask a reader for something.
const RULES = { USE_PROFILES: { html: true }, ADD_ATTR: ["target"], RETURN_DOM_FRAGMENT: true,
  FORBID_TAGS: ["style", "form", "input", "button", "select", "textarea", "video", "audio", "source", "picture"],
  FORBID_ATTR: ["style", "id", "name", "srcset", "background", "poster"], KEEP_CONTENT: true };

/** A heading's anchor as GitHub spells it, for a README's links to its own sections. */
export const slugOf = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

/**
 * `text`, the file at `path` in the repository, as a fragment. `source` is where the repository shows a file
 * (views.yaml `repository`; null when it has nowhere), and `images` the ones published beside it, under `base`.
 */
export function safeFragment(text, schemes, { path, source, images = [], base }) {
  const at = source ? { path, url: source } : null;
  const fragment = DOMPurify.sanitize(renderMarkdown(text, schemes, at, { html: true }), RULES);
  const doc = fragment.ownerDocument;
  for (const a of fragment.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (href.startsWith("#/")) continue; // one of the site's routes
    if (href.startsWith("#")) {
      a.dataset.anchor = decodeURIComponent(href.slice(1));
      a.setAttribute("href", "#/");
      continue;
    }
    const to = EXTERNAL.test(href) ? href : at && atSource(href, at);
    if (!to) { a.removeAttribute("href"); continue; }
    a.setAttribute("href", to);
    a.setAttribute("rel", "noopener");
    a.setAttribute("target", "_blank");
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
