// src/dom.js
// The few DOM helpers every page's renderer shares.
import { sourceHref } from "./core/view.js";

/** An element with string attributes and, optionally, text. */
export function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export const docLink = (code, text) => el("a", { href: `#/doc/${encodeURIComponent(code)}`, "data-doc": code }, text ?? code);

/** A document named by its code and title: the code is the link, the title plain text beside it
 *  (DP-016), so a long title reads as prose rather than a run of link. */
export const codeTitle = (code, title) =>
  title ? [docLink(code), " ", el("span", { class: "doc-title" }, title)] : [docLink(code)];

/** The link to a page's own file in the repository, where a mistake in it can be mended (ADR-031); [] when there is none. */
export function sourceLink(path, manifest) {
  const href = sourceHref(path, manifest);
  return href ? [el("a", { class: "source-link", href, rel: "noopener", target: "_blank", title: path }, `Source on ${manifest.repository.label}`)] : [];
}

/** A value's label, with the value itself when the label says something else. */
export const named = (v) => (v.label.toLowerCase() === v.value.toLowerCase() ? v.label : `${v.label} (${v.value})`);
