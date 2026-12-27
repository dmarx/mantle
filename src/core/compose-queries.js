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
  // A page a binding here writes is named once, as the binding (luria ADR-180).
  const ours = new Set(files.map((f) => f.output));
  const rendered = schemes.filter((s) => (s.render === "index" || s.render === "document") && !ours.has(s.output));
  const title = (prefix) => schemes.find((s) => s.prefix === prefix)?.title || prefix;
  const words = {
    // publication.py hands a scheme-document binding its scheme resolved: `{prefix, dir, ...}`.
    "scheme-document": (f) => `the ${title(f.scheme?.prefix ?? f.scheme)} document`,
    "record-description": () => "the record description",
    "configuration-reference": () => "the configuration reference",
    "docs-index": () => "the docs index",
  };
  const lines = [
    ...rendered.filter((s) => s.output).map((s) => `- the ${s.title || s.prefix} ${s.render === "index"
      ? "index and its per-value pages" : "document"}: \`${s.output}\``),
    ...rendered.filter((s) => !s.output).map((s) => `- the ${s.title || s.prefix} index: \`${s.dir}/README.md\``),
    ...journals.filter((j) => !ours.has(j.output)).map((j) => `- the ${j.title} books: \`${j.output}\``),
    ...chains.filter((c) => c.output).map((c) => `- the ${c.title} chain page: \`${c.output}\``),
    ...views.map((v) => `- the \`${v.name}\` view: \`${v.output}\``),
    ...files.map((f) => (f.layout === "documents"
      ? `- the ${f.scheme} documents mantle writes (\`${f.name}\`), each to the file its \`${f.field}\` names`
      : words[f.layout] ? `- ${words[f.layout](f)} mantle writes (\`${f.name}\`): \`${f.output}\``
        : `- the \`${f.name}\` file mantle writes: \`${f.output}\``)),
    // luria 3.0 writes no status reports: its record meta names no path for them.
    ...(paths.reports ? [`- the status reports: \`${paths.reports}\``] : []),
    // Once luria retires `paths.docs` neither page has a path but its binding's (luria ADR-180).
    ...(!paths.record || ours.has(paths.record) ? [] : [`- the record description: \`${paths.record}\``]),
    ...(!paths.configuration || ours.has(paths.configuration) ? []
      : [`- the configuration reference: \`${paths.configuration}\``]),
  ];
  return lines.join("\n");
}
