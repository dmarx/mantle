// src/core/graph-layout.js
// The layout half of a graph view (ADR-010): rows from a view's SQL
// (graph_sql.py) to the markdown luria writes for the same view. The page
// renders this markdown; check-graph.mjs compares it with luria's own
// pages. Wording and arrangement follow luria's `chains._render` and
// `view_templates/pattern.md.j2`; nothing here reads the record.
//
// `link(code)` is the target a step's code links to — the page's route in
// the browser, a path relative to the output in a committed page.
// `prose(text)` renders a blurb's bare codes; the page leaves them for its
// markdown renderer, a committed page has `luria link --fix` link them.

import { relativePath } from "./references.js";

const same = (text) => text;

/**
 * `link` and `prose` for a committed page at `output`: a code links to its file relative to the page, and a
 * blurb's bare codes are linked as `luria link --fix` links them. `paths` maps each code to its file.
 */
export function fileLinks(paths, output) {
  const here = output.includes("/") ? output.slice(0, output.lastIndexOf("/")) : "";
  const link = (code) => (paths.has(code) ? relativePath(here, paths.get(code)) : code);
  const prose = (text) => text.replace(/(?<![\w[/-])([A-Z][A-Z0-9]*-\d+)(?![\w\]-])/g,
    (m, code) => (paths.has(code) ? `[${code}](${link(code)})` : m));
  return { link, prose };
}

export function step(row, link, lead = "") {
  const facets = row.facets ? ` *(${row.facets})*` : "";
  return `${lead}[${row.code}](${link(row.code)}) — ${row.title}${facets}`;
}

// Rows of one chain grouped into lines, in the order the query gave them.
export function linesOf(rows) {
  const lines = [];
  let current = null;
  for (const row of rows) {
    if (!current || current.line !== row.line) {
      current = { line: row.line, common: [...(row.common ?? [])], spine: [], alongside: [] };
      lines.push(current);
    }
    current[row.kind === "spine" ? "spine" : "alongside"].push(row);
  }
  return lines;
}

// `chains._also`: the parents a step does not render under, one clause per
// relation that holds them, in the chain's relation order.
function also(view, row) {
  const extra = row.also ?? [];
  if (extra.length === 0) return "";
  const by = new Map();
  for (const { parent, fields } of extra) {
    for (const name of (fields?.length ? fields : [view.relation[0]])) {
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(parent);
    }
  }
  const rank = (name) => (view.relation.includes(name) ? view.relation.indexOf(name) : view.relation.length);
  const clauses = [...by.entries()].sort((a, b) => rank(a[0]) - rank(b[0]))
    .map(([name, parents]) => `also ${view.words[name] ?? name.replaceAll("_", " ")} ${parents.join(", ")}`);
  return " — " + clauses.join("; ");
}

// What holds a step to the one it nests under, where the chain walks more than one relation: nesting alone
// reads the same for a step that builds on its parent and one that corrects it (luria#213). A chain of one
// relation has said it at the top of the page.
function how(view, row) {
  if (view.relation.length < 2 || !row.how?.length) return "";
  return " — " + [...row.how].map((name) => view.words[name] ?? name.replaceAll("_", " ")).join(" and ");
}

function lineBlock(view, line, heading, link) {
  const head = line.spine[0] ?? line.alongside[0];
  const out = [`${heading} From ${head.title}`, ""];
  for (const row of line.spine) {
    const went = row.through ?? [];
    const through = went.length ? ` — through ${went.map((c) => `[${c}](${link(c)})`).join(", ")}` : "";
    // A step no root reaches is in a loop (luria's lint reports it): it has no depth, so it is not indented
    // under a step it does not follow, and the page says why it has no place in the order.
    const loop = row.cycle ? " — in a loop, so no step of it comes first" : "";
    out.push("  ".repeat(row.cycle ? 0 : Number(row.depth)) + "- " + step(row, link) + how(view, row) + through + also(view, row) + loop);
  }
  for (const row of line.alongside) out.push(step(row, link, "- alongside: "));
  out.push("");
  return out;
}

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function chainMarkdown(view, rows, { link = undefined, prose = same } = {}) {
  const lines = linesOf(rows);
  const count = `${lines.length} line${lines.length === 1 ? "" : "s"}`;
  const out = [`# ${view.title}`, "",
    `${count}, walked from ${view.spine} on ${view.scheme} documents. Each step explains itself; ` +
    "this page is the order they came in.", ""];
  if (!view.invariant) {
    for (const line of lines) out.push(...lineBlock(view, line, "##", link));
    return out.join("\n").trimEnd() + "\n";
  }
  out.push(`Grouped by \`${view.invariant}\`, which every line holds in common — a line about two things is ` +
    "listed under both.", "");
  const byValue = new Map();
  const unbound = [];
  for (const line of lines) {
    if (line.common.length === 0) unbound.push(line);
    for (const value of line.common) {
      if (!byValue.has(value)) byValue.set(value, []);
      byValue.get(value).push(line);
    }
  }
  const sections = [...byValue.keys()].sort(byCodePoint).map((v) => [v, byValue.get(v)]);
  if (unbound.length) sections.push([`Sharing no \`${view.invariant}\``, unbound]);
  for (const [value, group] of sections) {
    out.push(`## ${value}`, "");
    for (const line of group) out.push(...lineBlock(view, line, "###", link));
  }
  return out.join("\n").trimEnd() + "\n";
}

export function outlineMarkdown(view, rows, counts, { link = undefined, prose = same } = {}) {
  const out = [`# ${view.title}`, ""];
  if (view.blurb) out.push(prose(view.blurb), "");
  view.patterns.forEach((p, i) => {
    const n = Number(counts[i]);
    const name = view.patterns.length > 1 ? `**${p.name}** · ` : "";
    out.push(`${name}\`${p.match}\` · ${n} match${n === 1 ? "" : "es"}`, "");
  });
  if (rows.length === 0) out.push("No matches.");
  for (const row of rows) out.push("  ".repeat(Number(row.depth)) + "- " + step(row, link));
  return out.join("\n").trimEnd() + "\n";
}
