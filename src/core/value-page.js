// src/core/value-page.js
// One page per value of a field: the documents holding it, as a table of the
// scheme's index rows. This is the page luria's `luria:scheme-value.md.j2` view
// writes (luria `vocabularies.value_context`), written here so mantle can take
// it over once the output matches luria's (luria ADR-171, MA-ADR-025). Pure,
// so it runs in Node and in the page.
import { relativePath } from "./references.js";

export const TABLE_HEAD = "| # | Title | Summary | Status |\n|---|---|---|---|\n";
// A markdown link with a relative target: not an anchor, not root-relative, not a URL.
const RELATIVE_LINK = /(?<=\]\()(?![#/]|[A-Za-z][A-Za-z0-9+.-]*:)([^)\s]+)/g;
const NOTE = /\s+—\s+/;

/** `text` as one table cell: a `|` escaped once, however it was written. */
export const escapeCell = (text) => text.replace(/\\?\|/g, "\\|");

export const dirOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

function normalize(path) {
  const out = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && out.length && out[out.length - 1] !== "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

/** Relative link targets in `text`, written from `fromDir`, as they read from `toDir`. */
export function rebaseLinks(text, fromDir, toDir) {
  const prefix = relativePath(toDir, `${fromDir}/x`).slice(0, -1);
  if (!prefix) return text;
  return text.replace(RELATIVE_LINK, (target) => {
    const [path, ...frag] = target.split("#");
    return (path ? normalize(prefix + path) : path) + (frag.length ? `#${frag.join("#")}` : "");
  });
}

export const listOf = (raw) => (Array.isArray(raw) ? raw : raw === null || raw === undefined || raw === "" ? [] : [raw]);

/** The values a document is read as on `field`: as written, or the default when absent; null when a
 * single-valued field holds a list (the lint's to report). */
function effective(field, raw) {
  if (Array.isArray(raw) && !field.many) return null;
  const values = listOf(raw).filter((v) => v !== null && v !== "").map(String);
  if (!values.length && field.default !== null && field.default !== undefined) return listOf(field.default).map(String);
  return values;
}

/** `Superseded — by [ADR-003](…); note`, the status as luria's index row shows it. */
export function status(fm, successor, link) {
  const [value, ...rest] = String(fm.status ?? "").trim().split(NOTE);
  const note = String(fm.status_note ?? "").trim() || rest.join(" — ").trim();
  const codes = successor ? listOf(fm[successor]).map((c) => String(c).trim()).filter(Boolean) : [];
  const parts = [...(codes.length ? [`by ${codes.map(link).join(", ")}`] : []), ...(note ? [note] : [])];
  return parts.length ? `${value.trim()} — ${parts.join("; ")}` : value.trim();
}

/** A document as the scheme index's table row, for a page in `outDir`. */
export function row(d, { scheme, outDir, paths }) {
  const fm = d.frontmatter;
  const version = Number(fm.version || 1) > 1 ? ` v${Number(fm.version)}` : "";
  // A successor is linked from the scheme's directory, as a hand-written note's link was, and the whole
  // status is rebased with the rest of the row.
  const link = (code) => (paths.has(code) ? `[${code}](${relativePath(scheme.dir, paths.get(code))})` : code);
  const summary = rebaseLinks(String(fm.summary ?? "").trim(), scheme.dir, outDir);
  return `| [${d.code}](${relativePath(outDir, d.path)})${version} | ${escapeCell(d.title)} `
    + `| ${escapeCell(summary)} | ${escapeCell(rebaseLinks(status(fm, scheme.successor, link), scheme.dir, outDir))} |`;
}

/**
 * Each value's page: [{value, output, text}], text below the stamp.
 * `docs` are the scheme's documents in index order, each {code, title, path, frontmatter}; `paths`
 * maps every code to its file, for a successor in another scheme.
 */
/**
 * The documents under each value of `field`, in luria's order (`vocabularies._listing`): declared values as
 * declared, then, for an open field only, every other value a document holds, sorted. A closed field's
 * stray value is the lint's to report, and gets no entry.
 */
export function listing(field, docs) {
  const under = new Map(field.values.map((v) => [v.value, []]));
  const loose = new Map();
  for (const d of docs) {
    for (const v of effective(field, d.frontmatter[field.name]) ?? []) {
      if (under.has(v)) under.get(v).push(d);
      else if (!field.closed) (loose.get(v) ?? loose.set(v, []).get(v)).push(d);
    }
  }
  for (const v of [...loose.keys()].sort()) under.set(v, loose.get(v));
  return under;
}

export function valuePages(binding, docs, paths = new Map(docs.map((d) => [d.code, d.path]))) {
  const { scheme, field } = binding;
  const under = listing(field, docs);
  const meta = new Map(field.values.map((v) => [v.value, v]));
  const noun = scheme.prefix === "ADR" ? "decisions" : `${scheme.prefix} documents`;
  const isDefault = (v) => listOf(field.default).map(String).includes(v);
  return [...under].map(([value, listed]) => {
    const output = binding.output.replaceAll("{term}", () => value);
    const outDir = dirOf(output);
    const info = meta.get(value) ?? {};
    const about = field.about ? `*${field.about.label} — ${field.about.blurb}*\n\n` : "";
    const head = `**${info.label || value}**${info.blurb ? ` — ${info.blurb}` : ""}.`;
    const count = `${listed.length} of ${docs.length} ${noun}${isDefault(value) ? ` — the default when \`${field.name}:\` is absent` : ""}.`
      + ` Back to the [full index](${relativePath(outDir, scheme.index)}).`;
    const rows = listed.map((d) => row(d, { scheme, outDir, paths }));
    const text = `# ${scheme.prefix}s with \`${field.name}\` \`${value}\`\n\n${about}${head}\n\n${count}\n\n`
      + `${TABLE_HEAD}${rows.join("\n")}\n`;
    return { value, output, text };
  });
}
