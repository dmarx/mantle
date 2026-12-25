// src/core/compose.js
// The `composition` layout (MA-ADR-025 point 5): a tree of passages, walked
// from its root down each passage's `parts:`, laid out as one markdown file.
// A passage is its title as a heading at its depth, then its `preface:`
// passages a level down, then its body, then the result of the query it
// names, if any (or of each query of a list it names, in order), then its
// parts a level down. A preface is what must come
// before a passage's own text, such as a brief's standing instructions.
// Each block is trimmed, and blocks are joined by one blank line. A page laid
// out once per term of a vocabulary fills the term into each title and body
// (`{term.value}`, `{term.label}`, `{term.blurb}`) and hands it to each query.
// A passage with `heading: false` lays out no heading of its own, and its
// prefaces and parts at its own depth: a page whose top is not a heading,
// such as a README that opens on a logo and badges, then its own `# Title`
// in its body. A part or preface that names no document, a query the
// publication does not define and a cycle are refused by name. Pure: the caller supplies the
// entries and the queries.

/** The body below its `# CODE: title` heading, as luria's template reads a body. */
export function withoutTitle(body) {
  const lines = body.split("\n");
  const i = lines.findIndex((l) => l.trim());
  return i >= 0 && lines[i].startsWith("# ") ? lines.slice(i + 1).join("\n") : body;
}

/** `text` with a term's `{term.value}`, `{term.label}` and `{term.blurb}` filled in; as it is without one. */
export function fillTerm(text, term) {
  if (!term) return text;
  return text.replace(/\{term\.(value|label|blurb)\}/g, (_, key) => String(term[key] ?? ""));
}

/**
 * @param {string} root the root passage's code
 * @param {{entry: (code: string) => ({code, title, body, parts?: string[], preface?: string[], query?: string,
 *          heading?: boolean} | null),
 *          query: (name: string, entry: object, term?: object) => (string | null)}} source
 * @param {{value: string, label: string, blurb: string}} [term] the vocabulary term this page is laid out for
 */
export function compose(root, { entry, query }, term = null) {
  const lay = (code, depth, path, how) => {
    if (path.includes(code)) throw new Error(`the composition has a cycle: ${[...path, code].join(" → ")}`);
    const e = entry(code);
    if (!e) throw new Error(path.length ? `${path[path.length - 1]} lists ${how} ${code}, which is no document here`
      : `the composition's root ${code} is no document here`);
    const headless = e.heading === false;
    const blocks = headless ? [] : [`${"#".repeat(depth)} ${fillTerm(e.title, term)}`];
    const below = headless ? depth : depth + 1;
    for (const p of e.preface ?? []) blocks.push(lay(p, below, [...path, code], "preface"));
    const body = fillTerm(withoutTitle(e.body ?? ""), term).trim();
    if (body) blocks.push(body);
    // `query:` names one query, or a list of them laid out in order, such as a report's count and then its rows.
    for (const name of [e.query ?? []].flat()) {
      const result = query(name, e, term);
      if (result === null || result === undefined) {
        throw new Error(`${code} names the query \`${name}\`, which this publication does not define`);
      }
      if (result.trim()) blocks.push(result.trim());
    }
    for (const part of e.parts ?? []) blocks.push(lay(part, below, [...path, code], "part"));
    return blocks.join("\n\n");
  };
  return `${lay(root, 1, [], "part")}\n`;
}
