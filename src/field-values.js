// src/field-values.js
// A field's values as the site shows them, in a list's cell and on a document's page: pills, links, or text.
import { el } from "./dom.js";
import { renderField } from "./core/markdown.js";
import { termHref } from "./core/terms.js";
import { pillsOf } from "./core/view.js";

// Values as the pills the site configured (ADR-016), or null when the field
// isn't pills. The colour goes in through setProperty, so a views.yaml value can only
// ever be a CSS value.
export function pillNodes(view, field, value) {
  const pills = pillsOf(view, field, value);
  if (!pills) return null;
  return pills.map((pill) => {
    const node = el("span", { class: "pill", "data-value": pill.value ?? pill.text, ...(pill.value ? { title: pill.value } : {}) }, pill.text);
    if (pill.color) { node.classList.add("colored"); node.style.setProperty("--pill", pill.color); }
    return node;
  });
}

// A cell's vocabulary values, each a link where it leads (cellValues): pills when the site shows
// the field as pills, else the values comma-separated. A value that leads nowhere is not a link.
export function linkedValues(view, field, values) {
  const pills = pillNodes(view, field, values.map((x) => x.value));
  const nodes = [];
  values.forEach((x, i) => {
    if (i && !pills) nodes.push(document.createTextNode(", "));
    const shown = pills?.[i] ?? el("span", { "data-value": x.value }, x.value);
    if (!x.href) { nodes.push(shown); return; }
    const a = el("a", { href: x.href, ...(x.href.startsWith("#/terms/") ? { "data-term": x.value } : {}) });
    a.append(shown);
    nodes.push(a);
  });
  return nodes;
}

// A field's value as a document's page shows it when it is neither pills nor links: inline markdown, each
// value of a described vocabulary in an element of its own, for its note (field-note.js).
export function plainValues(value, field, scheme, manifest) {
  const html = (v) => { const span = el("span"); span.innerHTML = renderField(v, manifest.schemes); return span; }; // safe HTML
  // A record, or a list of them, renders whole: one list (renderField), never a list per entry.
  const records = typeof value === "object" && (!Array.isArray(value) || value.some((v) => typeof v === "object" && v !== null));
  if (!manifest.meanings?.fields[scheme]?.[field] || value === null || records) return [...html(value).childNodes];
  return [value].flat().flatMap((v, i) => {
    const span = html(v);
    span.dataset.value = String(v);
    return i ? [", ", span] : [span];
  });
}

/** A document's values of a term-indexed field, each a link to its term's page. */
export function termLinks(field, value) {
  const span = el("span", { class: "terms" });
  (Array.isArray(value) ? value : [value]).forEach((v, i) => {
    if (i) span.append(", ");
    span.append(el("a", { href: termHref({ field, value: String(v) }), "data-term": String(v) }, String(v)));
  });
  return span;
}
