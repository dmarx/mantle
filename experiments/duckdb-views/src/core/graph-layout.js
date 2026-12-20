// experiments/duckdb-views/src/core/graph-layout.js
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

const same = (text) => text;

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

function lineBlock(view, line, heading, link) {
  const head = line.spine[0] ?? line.alongside[0];
  const out = [`${heading} From ${head.title}`, ""];
  for (const row of line.spine) {
    const went = row.through ?? [];
    const through = went.length ? ` — through ${went.map((c) => `[${c}](${link(c)})`).join(", ")}` : "";
    out.push("  ".repeat(Number(row.depth)) + "- " + step(row, link) + through + also(view, row));
  }
  for (const row of line.alongside) out.push(step(row, link, "- alongside: "));
  out.push("");
  return out;
}

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function chainMarkdown(view, rows, { link, prose = same } = {}) {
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

export function outlineMarkdown(view, rows, counts, { link, prose = same } = {}) {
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
