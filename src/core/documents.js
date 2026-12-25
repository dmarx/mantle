// src/core/documents.js
// The `documents` layout: every document of one scheme written to the file
// its own frontmatter names (`field`, by default `path`), each laid out as a
// composition rooted at itself. A record's hand-written docs (a README, a
// how-to) are documents of the record this way and still read as the files
// they always were. Where a document is written is where a reference to it
// lands, from every file mantle writes, so a published page links the page
// and not its source. Pure; the caller reads the documents.

const UNSAFE = (p) => !p || p.startsWith("/") || p.split("/").includes("..") || !p.endsWith(".md");

/**
 * Where each document of a `documents` binding is written: [{code, source, output}], in code order.
 * `docs` is [{code, path, frontmatter}] of the binding's scheme. A document that names no file, a file
 * outside the record, and two documents written to one file are refused by name.
 */
export function placements(binding, docs) {
  const field = binding.field ?? "path";
  const out = [];
  const seen = new Map();
  for (const d of [...docs].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))) {
    const output = d.frontmatter?.[field];
    if (typeof output !== "string" || UNSAFE(output)) {
      throw new Error(`files.${binding.name}: ${d.code} names no file to be written to: its \`${field}\` must be ` +
        `a .md path relative to the record's root, not ${JSON.stringify(output ?? null)}`);
    }
    if (seen.has(output)) {
      throw new Error(`files.${binding.name}: ${seen.get(output)} and ${d.code} are both written to ${output}`);
    }
    seen.set(output, d.code);
    out.push({ code: d.code, source: d.path, output });
  }
  return out;
}
