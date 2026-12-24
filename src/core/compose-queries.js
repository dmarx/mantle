// src/core/compose-queries.js
// The layouts of the queries a composition's passages name (MA-ADR-025):
// views.yaml's `queries`, resolved by mantle/publication.py. Pure; the
// caller runs the selection and says how a code is linked.

/** `documents`: each row as a link to its document and its title, in the order given. */
export function documentsList(rows, link) {
  return rows.map((r) => `- [${r.code}](${link(r.code)}): ${r.title}`).join("\n");
}

/**
 * `generated`: the files luria writes (record-meta's `generated`), in the order
 * and the words of luria's bootloader template, which it replaces, and the
 * files this publication writes (`files`), after luria's views.
 */
export function generatedList({ schemes, journals, chains, views, paths }, files = []) {
  const lines = [
    ...schemes.filter((s) => s.output).map((s) => `- the ${s.title || s.prefix} ${s.render === "index"
      ? "index and its per-value pages" : "document"}: \`${s.output}\``),
    ...schemes.filter((s) => !s.output).map((s) => `- the ${s.title || s.prefix} index: \`${s.dir}/README.md\``),
    ...journals.map((j) => `- the ${j.title} books: \`${j.output}\``),
    ...chains.map((c) => `- the ${c.title} chain page: \`${c.output}\``),
    ...views.map((v) => `- the \`${v.name}\` view: \`${v.output}\``),
    ...files.map((f) => `- the \`${f.name}\` file mantle writes: \`${f.output}\``),
    `- the status reports: \`${paths.reports}\``,
    `- the record description: \`${paths.record}\``,
    `- the configuration reference: \`${paths.configuration}\``,
  ];
  return lines.join("\n");
}
