// src/core/compose.js
// The `composition` layout (MA-ADR-025 point 5): a tree of passages, walked
// from its root down each passage's `parts:`, laid out as one markdown file.
// A passage is its title as a heading at its depth, then its body, then the
// result of the query it names, if any, then its parts. Each block is
// trimmed, and blocks are joined by one blank line. A part that names no
// document, a query the publication does not define and a cycle are refused
// by name. Pure: the caller supplies the entries and the queries.

/** The body below its `# CODE: title` heading, as luria's template reads a body. */
export function withoutTitle(body) {
  const lines = body.split("\n");
  const i = lines.findIndex((l) => l.trim());
  return i >= 0 && lines[i].startsWith("# ") ? lines.slice(i + 1).join("\n") : body;
}

/**
 * @param {string} root the root passage's code
 * @param {{entry: (code: string) => ({code, title, body, parts?: string[], query?: string} | null),
 *          query: (name: string, entry: object) => (string | null)}} source
 */
export function compose(root, { entry, query }) {
  const lay = (code, depth, path) => {
    if (path.includes(code)) throw new Error(`the composition has a cycle: ${[...path, code].join(" → ")}`);
    const e = entry(code);
    if (!e) throw new Error(path.length ? `${path[path.length - 1]} lists part ${code}, which is no document here`
      : `the composition's root ${code} is no document here`);
    const blocks = [`${"#".repeat(depth)} ${e.title}`];
    const body = withoutTitle(e.body ?? "").trim();
    if (body) blocks.push(body);
    if (e.query) {
      const result = query(e.query, e);
      if (result === null || result === undefined) {
        throw new Error(`${code} names the query \`${e.query}\`, which this publication does not define`);
      }
      if (result.trim()) blocks.push(result.trim());
    }
    for (const part of e.parts ?? []) blocks.push(lay(part, depth + 1, [...path, code]));
    return blocks.join("\n\n");
  };
  return `${lay(root, 1, [])}\n`;
}
