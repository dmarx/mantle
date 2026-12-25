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
  // Only what luria still writes: a scheme it renders (`document`, or before luria 3.0 `index`), a chain
  // page it writes, and a journal's books no binding here writes in its place (luria ADR-171).
  const rendered = schemes.filter((s) => s.render === "index" || s.render === "document");
  const ours = new Set(files.map((f) => f.output));
  const lines = [
    ...rendered.filter((s) => s.output).map((s) => `- the ${s.title || s.prefix} ${s.render === "index"
      ? "index and its per-value pages" : "document"}: \`${s.output}\``),
    ...rendered.filter((s) => !s.output).map((s) => `- the ${s.title || s.prefix} index: \`${s.dir}/README.md\``),
    ...journals.filter((j) => !ours.has(j.output)).map((j) => `- the ${j.title} books: \`${j.output}\``),
    ...chains.filter((c) => c.output).map((c) => `- the ${c.title} chain page: \`${c.output}\``),
    ...views.map((v) => `- the \`${v.name}\` view: \`${v.output}\``),
    ...files.map((f) => (f.layout === "documents"
      ? `- the ${f.scheme} documents mantle writes (\`${f.name}\`), each to the file its \`${f.field}\` names`
      : `- the \`${f.name}\` file mantle writes: \`${f.output}\``)),
    // luria 3.0 writes no status reports: its record meta names no path for them.
    ...(paths.reports ? [`- the status reports: \`${paths.reports}\``] : []),
    `- the record description: \`${paths.record}\``,
    `- the configuration reference: \`${paths.configuration}\``,
  ];
  return lines.join("\n");
}
