// src/core/references.js
// A source's references, written for the file a publication writes
// (MA-ADR-025 point 4). A body holds each reference to the record in one of
// three forms: a markdown link relative to the source file, a wikilink
// (`[[CODE]]`, `[[CODE|label]]`, `[[CODE#section]]`), or a bare code. Each
// becomes a markdown link relative to the output file. A code that names no
// document here is left as written, never dropped. Code spans and fenced
// blocks are text, not references. Pure, so it runs in the page and in Node.

const CODE = /(?<![\w[/#-])([A-Z][A-Z0-9]*-(?:\d+|tmp[a-z0-9]+))(?![\w\]-])/g;
const WIKILINK = /\[\[([A-Z][A-Z0-9]*-(?:\d+|tmp[a-z0-9]+))(#[^|\]]*)?(?:\|([^\]]*))?\]\]/g;
const LINK = /(!?\[[^\]]*\]\()([^)\s]+)(\))/g;
const EXTERNAL = /^(?:[#/]|[A-Za-z][A-Za-z0-9+.-]*:)/;

function normalize(path) {
  const out = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && out.length && out[out.length - 1] !== "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}

const dirOf = (path) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");

/** `to` (relative to the root) as a link from directory `fromDir`. */
export function relativePath(fromDir, to) {
  const from = normalize(fromDir).split("/").filter(Boolean);
  const target = normalize(to).split("/");
  let i = 0;
  while (i < from.length && i < target.length - 1 && from[i] === target[i]) i += 1;
  return [...Array(from.length - i).fill(".."), ...target.slice(i)].join("/");
}

/** Split text into prose and the spans that are not references (fences, code spans). */
function segments(text) {
  const out = [];
  // A fenced block, a code span, or an HTML comment: a directive in a comment names a code, it does not
  // cite it, and luria's linking leaves comments as written.
  const re = /(^ {0,3}(```|~~~)[^\n]*\n[\s\S]*?^ {0,3}\2[^\n]*$)|(`+)[^`]*?\3|<!--[\s\S]*?-->/gm;
  let at = 0;
  for (const m of text.matchAll(re)) {
    out.push({ prose: true, text: text.slice(at, m.index) }, { prose: false, text: m[0] });
    at = m.index + m[0].length;
  }
  out.push({ prose: true, text: text.slice(at) });
  return out;
}

/** `text`, written in `source`, as it reads from `output`; `paths` maps a code to its file. */
export function rebase(text, { source, output, paths, site = null }) {
  const sourceDir = dirOf(source);
  const outDir = dirOf(output);
  const toCode = (code) => relativePath(outDir, paths.get(code));
  const prose = (s) => {
    // Links first, so a code in a link's label or target is not linked again.
    const parts = [];
    let at = 0;
    const re = new RegExp(`${WIKILINK.source}|${LINK.source}`, "g");
    for (const m of s.matchAll(re)) {
      parts.push({ bare: s.slice(at, m.index) });
      if (m[1] !== undefined) {
        const [whole, code, section = "", label] = m;
        parts.push({ done: paths.has(code) ? `[${label ?? code}](${toCode(code)}${section})` : whole });
      } else {
        const [, open, target, close] = m.slice(3);
        // A site route (`#/page/...`) is the site's page: in a file it is written against the site (ADR-026).
        parts.push({ done: site && target.startsWith("#/") ? `${open}${site}${target}${close}`
          : EXTERNAL.test(target) ? m[0] : `${open}${rebased(target)}${close}` });
      }
      at = m.index + m[0].length;
    }
    parts.push({ bare: s.slice(at) });
    return parts.map((p) => p.done ?? p.bare.replace(CODE, (c) => (paths.has(c) ? `[${c}](${toCode(c)})` : c))).join("");
  };
  const rebased = (target) => {
    // Written in the frame it is read in, a target already resolves; its spelling is the author's.
    if (sourceDir === outDir) return target;
    const [path, ...fragment] = target.split("#");
    const resolved = path ? relativePath(outDir, normalize(sourceDir ? `${sourceDir}/${path}` : path)) : "";
    return resolved + (fragment.length ? `#${fragment.join("#")}` : "");
  };
  return segments(text).map((s) => (s.prose ? prose(s.text) : s.text)).join("");
}
