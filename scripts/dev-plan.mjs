// scripts/dev-plan.mjs
// What `scripts/dev.mjs` decides, apart from what it does: which build a changed file needs, what to show of one that
// failed, and the page's side of it.
import { extname, sep } from "node:path";

const CODE = new Set([".jsx", ".mdx", ".js", ".mjs", ".ts", ".tsx", ".css"]);
const RECORD = new Set([".md", ".yaml", ".yml", ".png", ".svg", ".jpg", ".jpeg", ".gif", ".webp"]);

/**
 * The least that shows what changed: null for nothing the site is made of, `{site: true}` for all of it, or `{pages}`, the
 * record's own pages to lay out again before the templates are bundled. `paths` are relative to the record's root;
 * `uses` has each of those pages' files, {newest: Set of paths}; `failed`, that the last build did, so that what its
 * templates use may not be known.
 */
export function plan(paths, { uses = {}, failed = false } = {}) {
  const kept = paths.filter((p) => !p.split(sep).some((part) => part.startsWith(".") || part === "node_modules") && p !== "jsconfig.json");
  const code = kept.filter((p) => CODE.has(extname(p)));
  if (kept.some((p) => RECORD.has(extname(p)))) return { site: true };
  if (!code.length) return null;
  return { pages: Object.keys(uses).filter((name) => failed || code.some((p) => uses[name].has(p))) };
}

/** What a build said went wrong, without where in mantle, Node or Python it was said. */
export function reason(output) {
  // An error nothing caught is the last thing said, after where it was thrown. What mantle says itself has no such line.
  const thrown = [...output.matchAll(/^\w*(?:Error|Exception): /gm)].at(-1);
  // Node prints an error's cause after it, which says the same again.
  const lines = (thrown ? output.slice(thrown.index + thrown[0].length).split(/(?: \{)?\n\s+\[cause\]: /)[0] : output).split("\n")
    .filter((l) => !/^\s+at |^Node\.js v|\| (?:INFO|WARNING|SUCCESS) /.test(l));
  return lines.join("\n").replace(/\n{2,}/g, "\n").trim().slice(-3000) || "the build failed, and said nothing";
}

/** In the page: says a build is being made or what stopped it, and shows the page again when one is done. */
export function listen() {
  const box = document.createElement("pre");
  box.id = "mantle-dev";
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;inset:auto 1rem 1rem;z-index:99;margin:0;padding:.75rem 1rem;max-height:60vh;overflow:auto;white-space:pre-wrap;border-radius:8px;font:13px/1.5 ui-monospace,monospace;color:#fff;background:#333";
  new EventSource("/mantle-dev").onmessage = ({ data }) => {
    const { state, text } = JSON.parse(data);
    if (state === "built") { location.reload(); return; }
    box.textContent = text;
    box.style.background = state === "failed" ? "#8a2f20" : "#333";
    if (text) document.body.append(box); else box.remove();
  };
}
