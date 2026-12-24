// src/core/scheme-index.js
// A scheme's index page, as luria's `adr_index.render_index` writes it: the
// scheme's README.stub (or luria's default), with `{categories}` replaced by
// a block per grouped field (`vocabularies.index_blocks`) and `{table}` by
// the status legend (`statuses.legend`) above every document's row. Written
// here so mantle can take the page over once its output matches luria's
// (luria ADR-171). Pure; the caller reads the stub.
import { relativePath } from "./references.js";
import { TABLE_HEAD, dirOf, listOf, listing, row } from "./value-page.js";

const DEFAULT_STUB = "# {title}\n\n<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->\n\n"
  + "{categories}\n\n{table}\n";

const LEGEND_HEAD = "What the status column means in this scheme — the words are luria's, the meanings are this "
  + "project's.\n\n| Status | | Means |\n|---|---|---|\n";

function legend(rows) {
  if (!rows.length) return "";
  const line = (r) => `| \`${r.value}\` | ${r.label} | ${r.blurb ? r.blurb[0].toUpperCase() + r.blurb.slice(1) : ""} |`;
  return `${LEGEND_HEAD}${rows.map(line).join("\n")}\n`;
}

/** A document's chip on the axis: its number, or a temporary document's tail. */
const chip = (code) => code.slice(code.lastIndexOf("-") + 1);

function blocks(binding, docs, here) {
  const { scheme, fields, valuePages = {} } = binding;
  const linked = (text, field, value) => {
    const page = valuePages[field];
    return page ? `[${text}](${relativePath(here, page.replaceAll("{term}", () => value))})` : text;
  };
  const out = [];
  for (const field of fields) {
    const under = listing(field, docs);
    const meta = new Map(field.values.map((v) => [v.value, v]));
    const label = (value) => meta.get(value)?.label || value;
    if (field.name === scheme.axis) {
      for (const [value, listed] of under) {
        const blurb = meta.get(value)?.blurb ? ` — ${meta.get(value).blurb}` : "";
        const head = `**${linked(label(value), field.name, value)}** (${listed.length})${blurb}`;
        const links = listed.map((d) => `[${chip(d.code)}](${relativePath(here, d.path)})`).join(" · ");
        out.push(listed.length ? `${head}:\n${links}` : `${head}.`);
      }
      continue;
    }
    const defaults = listOf(field.default).map(String);
    const chips = [...under].map(([value, listed]) =>
      `${linked(label(value), field.name, value)} (${listed.length}${defaults.includes(value) ? ", the default" : ""})`);
    if (chips.length) out.push(`**By ${field.name.replaceAll("_", " ")}:** ${chips.join(" · ")}`);
  }
  return out.join("\n\n");
}

/** The index page's text. `docs` in index order, each {code, title, path, frontmatter}; `stub` the
 * scheme's README.stub, or null for luria's default. */
export function schemeIndex(binding, docs, stub, paths = new Map(docs.map((d) => [d.code, d.path]))) {
  const { scheme } = binding;
  const here = dirOf(binding.output);
  const prose = stub ?? DEFAULT_STUB.replace("{title}",
    scheme.prefix === "ADR" ? "Architecture decision records" : `${scheme.prefix} documents`);
  const declared = legend(scheme.legend ?? []);
  const table = `${declared ? `${declared}\n` : ""}${TABLE_HEAD}`
    + `${docs.map((d) => row(d, { scheme, outDir: here, paths })).join("\n")}\n`;
  // Two passes, as luria's two str.replace calls are: every {categories}, then every {table}.
  const categories = blocks(binding, docs, here);
  return prose.replaceAll("{categories}", () => categories).replaceAll("{table}", () => table);
}
