// src/core/shell.js
// What of the bar the build already knows: the site's name, whether it has docs and can be talked to, where its
// repository is. Written into index.html (scripts/build.mjs), so a page has its own name from the
// first paint, not mantle's until the manifest arrives (ADR-031). Pure, so the tests run it in Node.
import { siteTitle } from "./view.js";

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** `html`, the shell as the repository has it, as `manifest`'s site opens. A part it can't find is refused: a silent miss would bring the flash back. */
export function shell(html, manifest, { talk = false } = {}) {
  const { docs, repository } = manifest;
  const title = esc(siteTitle(manifest));
  const put = (from, to) => {
    if (html.split(from).length !== 2) throw new Error(`index.html should have ${from} once, for the site's own`);
    html = html.replace(from, () => to);
  };
  put("<title>mantle</title>", `<title>${title}</title>`);
  put('<a class="brand" href="#/">mantle</a>', `<a class="brand" href="#/">${title}</a>`);
  if (docs) {
    put('data-part="docs" hidden>', 'data-part="docs">');
    put(">Browse</a>", ">Record</a>");
  }
  if (talk) put('data-part="talk" hidden>', 'data-part="talk">');
  if (repository) {
    put('<a data-part="repository" hidden></a>', `<a data-part="repository" href="${esc(repository.url)}" rel="noopener" target="_blank">${esc(repository.label)}</a>`);
  }
  return html;
}
