// src/core/shell.js
// index.html as a site opens with it: its name and its header, written in when the site is built (scripts/build.mjs),
// so both are there from the first paint, before any script runs (ADR-031). Pure, so the tests run it in Node.
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** `html`, the shell as the repository has it, with `header`, the HTML of `site` (core/header.js). A part it can't find is refused: a silent miss would bring the flash back. */
export function shell(html, site, header) {
  const put = (from, to) => {
    if (html.split(from).length !== 2) throw new Error(`index.html should have ${from} once, for the site's own`);
    html = html.replace(from, () => to);
  };
  put("<title>mantle</title>", `<title>${esc(site.title)}</title>`);
  // What the header was written from goes with it, for the browser to start from the same.
  put('<header id="bar"></header>', `<header id="bar">${header}</header>\n  <script type="application/json" id="site">${JSON.stringify(site).replaceAll("<", "\\u003c")}</script>`);
  return html;
}
