// src/core/sql-layout.js
// The layouts of a `select: sql` query (ADR-026): the rows a passage's
// query returns, laid out as a table, a list, or sections grouped by a
// column, each section's rows laid out in turn. A section's heading is
// optional; `members` names the column a LEFT JOIN leaves null on a group
// with no members, so that group lays out no rows. A format string fills
// `{column}` from a row: a list is joined by ", ", a null is nothing. Codes
// are written bare; the caller links them for the surface it writes. Pure.

const LAYOUTS = ["table", "list", "lines", "sections", "tree"];

/** `format` with each `{column}` filled from `row`. `strict` refuses a column the row lacks. */
export function fill(format, row, { strict = false } = {}) {
  return String(format).replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, name) => {
    if (!(name in row)) {
      if (strict) throw new Error(`\`${name}\` is not a column of the query; it returns ${Object.keys(row).join(", ")}`);
      return "";
    }
    const v = row[name];
    if (v === null || v === undefined) return "";
    return Array.isArray(v) ? v.join(", ") : String(v);
  });
}

const cell = (text) => text.replaceAll("|", "\\|").replace(/\s*\n\s*/g, " ");

/** The markdown `spec` lays `rows` out as. */
export function sqlLayout(spec, rows) {
  if (!LAYOUTS.includes(spec.layout)) throw new Error(`layout \`${spec.layout}\` is not one of ${LAYOUTS.join(", ")}`);
  if (!rows.length) return spec.empty ?? "";
  const strict = { strict: true };
  if (spec.layout === "list") return rows.map((r) => `- ${fill(spec.item, r, strict)}`).join("\n");
  if (spec.layout === "tree") return treeLayout(spec, rows);
  // Lines: each row is its own line, so a recursive query can indent, nest and head them itself.
  if (spec.layout === "lines") return rows.map((r) => fill(spec.item, r, strict)).join("\n");
  if (spec.layout === "table") {
    const head = `| ${spec.columns.map((c) => c.header).join(" | ")} |`;
    const rule = `|${spec.columns.map(() => "---").join("|")}|`;
    const body = rows.map((r) => `| ${spec.columns.map((c) => cell(fill(c.value, r, strict))).join(" | ")} |`);
    return [head, rule, ...body].join("\n");
  }
  // Sections: in the order the query returns their first rows, so the SQL decides the order.
  const groups = new Map();
  for (const r of rows) {
    if (!(spec.by in r)) throw new Error(`\`${spec.by}\` is not a column of the query; it returns ${Object.keys(r).join(", ")}`);
    const key = JSON.stringify(r[spec.by]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const blocks = [];
  for (const group of groups.values()) {
    if (spec.heading) blocks.push(`${"#".repeat(spec.level ?? 2)} ${fill(spec.heading, group[0], strict)}`);
    const intro = spec.intro ? fill(spec.intro, group[0], strict).trim() : "";
    if (intro) blocks.push(intro);
    // `members`: a group a LEFT JOIN keeps with no members has one row, null in this column; it lays out none.
    const members = spec.members ? group.filter((r) => r[spec.members] !== null && r[spec.members] !== undefined) : group;
    const inner = spec.then ? sqlLayout(spec.then, members).trim() : "";
    if (inner) blocks.push(inner);
  }
  return blocks.join("\n\n");
}

// A tree: one row per edge of the walk, `node` under `parent` (null for a root), walked depth-first
// from the roots in the order the query returns them. A node is laid out by `item` the first time it
// is met and by `again` (or `item`) after that, without its subtree, so a cycle ends; a root already
// met is skipped. `heading`, at `level`, comes before each root laid out.
function treeLayout(spec, rows) {
  for (const column of ["node", "parent"]) {
    if (!(column in rows[0])) throw new Error(`\`${column}\` is not a column of the query; it returns ${Object.keys(rows[0]).join(", ")}`);
  }
  const strict = { strict: true };
  const roots = [];
  const children = new Map();
  for (const r of rows) {
    if (r.parent === null || r.parent === undefined) roots.push(r);
    else {
      if (!children.has(r.parent)) children.set(r.parent, []);
      children.get(r.parent).push(r);
    }
  }
  const seen = new Set();
  const walk = (r, depth, out) => {
    const indent = "  ".repeat(depth);
    if (seen.has(r.node)) {
      out.push(`${indent}- ${fill(spec.again ?? spec.item, r, strict)}`);
      return;
    }
    seen.add(r.node);
    out.push(`${indent}- ${fill(spec.item, r, strict)}`);
    for (const child of children.get(r.node) ?? []) walk(child, depth + 1, out);
  };
  const blocks = [];
  for (const root of roots) {
    if (seen.has(root.node)) continue;
    const out = [];
    walk(root, 0, out);
    blocks.push((spec.heading ? `${"#".repeat(spec.level ?? 2)} ${fill(spec.heading, root, strict)}\n\n` : "") + out.join("\n"));
  }
  return blocks.join(spec.heading ? "\n\n" : "\n");
}
