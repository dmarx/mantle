// src/core/markdown.js
// A document body or field as HTML, safe to set as innerHTML. Raw HTML is
// parsed (so a comment is found as one token, even across lines) but never
// rendered: an HTML comment is dropped, since in a record it is a directive
// to luria, not content, and any other HTML is shown escaped. markdown-it
// refuses javascript: and similar links. Links are made to work here:
// - a link to a code's file (`../../record/decisions.d/ADR-018.md`, from
//   whatever frame `luria link --fix` resolved it in) routes to that
//   document's page;
// - a bare code of a known scheme is a citation, as luria reads it, and is
//   linked; a code in backticks is a mention and is left alone;
// - a link to one of the site's routes (`#/page/...`) stays in the site;
// - an external link opens in a new tab;
// - any other relative link or image names a file this site does not
//   publish, so it is shown as text that says so, never fetched; unless the
//   caller says where the body's source is and where its repository shows a
//   file (a docs page, views.yaml `docs.source_url`), when the link is read
//   from the source and opens there.
// With `html: true` the tags that format text (SHOWN) and the images are left in the output, which
// is then NOT safe until src/safe-html.js has been over it: that is how the page shows a body
// (ADR-031). Any other tag is still shown as written, so a placeholder such as `<name>` is not lost.
import MarkdownIt from "markdown-it";

const CODE_FILE = /(?:^|\/)([A-Z][A-Z0-9]*-[A-Za-z0-9]+)\.md(?:#.*)?$/;
const EXTERNAL = /^(?:https?:|mailto:)/i;
const TAG = /<\/?([a-z][\w:-]*)(?=[\s/>])[^>]*>/gi;
const SHOWN = new Set(("a abbr b blockquote br caption center cite code col colgroup dd del details dfn div dl dt em figcaption " +
  "figure h1 h2 h3 h4 h5 h6 hr i img ins kbd li mark ol p pre q rp rt ruby s samp small span strike strong sub summary sup " +
  "table tbody td tfoot th thead tr tt u ul var wbr").split(" "));
// What wraps an image to offer others in its place: dropped, and the image kept.
const DROPPED = new Set(["picture", "source"]);

function linkBareCodes(md, schemes) {
  if (schemes.length === 0) return;
  const names = schemes.map((s) => s.replace(/[^A-Z0-9]/g, "")).join("|");
  const pattern = `(?<![\\w-])((?:${names})-(?:\\d+|tmp[a-z0-9]+))(?![\\w-])`;
  const bare = new RegExp(pattern, "g"); // for matchAll
  const has = new RegExp(pattern); // for test: no lastIndex carried between tokens
  md.core.ruler.after("inline", "link_bare_codes", (state) => {
    for (const block of state.tokens) {
      if (block.type !== "inline" || !block.children) continue;
      const out = [];
      let inLink = 0;
      for (const tok of block.children) {
        if (tok.type === "link_open") inLink++;
        if (tok.type === "link_close") inLink--;
        if (tok.type !== "text" || inLink > 0 || !has.test(tok.content)) {
          out.push(tok);
          continue;
        }
        let at = 0;
        for (const m of tok.content.matchAll(bare)) {
          if (m.index > at) out.push(Object.assign(new state.Token("text", "", 0), { content: tok.content.slice(at, m.index) }));
          const open = new state.Token("link_open", "a", 1);
          open.attrs = [["href", `#/doc/${m[1]}`]];
          out.push(open, Object.assign(new state.Token("text", "", 0), { content: m[1] }), new state.Token("link_close", "a", -1));
          at = m.index + m[1].length;
        }
        if (at < tok.content.length) out.push(Object.assign(new state.Token("text", "", 0), { content: tok.content.slice(at) }));
      }
      block.children = out;
    }
  });
}

function escapeHtml(md) {
  const said = (tokens, i) => tokens[i].content.replace(/<!--[\s\S]*?-->/g, "");
  const esc = md.utils.escapeHtml;
  const tag = (whole, name) => (SHOWN.has(name.toLowerCase()) ? whole : DROPPED.has(name.toLowerCase()) ? "" : esc(whole));
  const formats = (text) => [...text.matchAll(TAG)].some((m) => SHOWN.has(m[1].toLowerCase()));
  const shown = (tokens, i, _opts, env) => (env.html ? said(tokens, i).replace(TAG, tag) : esc(said(tokens, i)));
  md.renderer.rules.html_block = (tokens, i, opts, env) => {
    // A block with no tag that formats is text that happens to begin with a `<`.
    if (env.html && formats(said(tokens, i))) return shown(tokens, i, opts, env);
    const text = shown(tokens, i, opts, {});
    return text.trim() ? `<p>${text}</p>\n` : "";
  };
  md.renderer.rules.html_inline = shown;
}

function rewriteLinks(md) {
  const esc = md.utils.escapeHtml;
  // A link's close tag must match what its open became: a stack per render.
  md.renderer.rules.link_open = (tokens, i, _opts, env) => {
    const href = tokens[i].attrGet("href") ?? "";
    (env.closes ??= []);
    // Only a relative path is a document of this record: an absolute URL to a file
    // named like a code (another record's ADR-071.md) is that record's, not ours.
    const code = href.startsWith("#/doc/") ? href.slice(6) : EXTERNAL.test(href) ? null : href.match(CODE_FILE)?.[1];
    if (code) {
      env.closes.push("</a>");
      return `<a href="#/doc/${esc(code)}" data-doc="${esc(code)}">`;
    }
    if (href.startsWith("#/")) { // one of the site's own routes, such as a page's per-term pages (ADR-026)
      env.closes.push("</a>");
      return `<a href="${esc(href)}">`;
    }
    if (env.html && href.startsWith("#")) { // a section of the page itself
      env.closes.push("</a>");
      return `<a href="${esc(href)}">`;
    }
    if (EXTERNAL.test(href)) {
      env.closes.push("</a>");
      return `<a href="${esc(href)}" rel="noopener" target="_blank">`;
    }
    const shown = env.source?.url && !href.startsWith("#") ? atSource(href, env.source) : null;
    if (shown) {
      env.closes.push("</a>");
      return `<a href="${esc(shown)}" class="source" rel="noopener" target="_blank">`;
    }
    env.closes.push("</span>");
    return `<span class="unpublished" title="not published here: ${esc(href)}">`;
  };
  md.renderer.rules.link_close = (_tokens, _i, _opts, env) => env.closes.pop();
  md.renderer.rules.image = (tokens, i, _opts, env) => {
    const tok = tokens[i];
    const alt = tok.children ? md.renderer.renderInlineAsText(tok.children, md.options, {}) : tok.content;
    if (env.html) return `<img src="${esc(tok.attrGet("src") ?? "")}" alt="${esc(alt)}">`;
    return `<span class="unpublished" title="not published here: ${esc(tok.attrGet("src") ?? "")}">${esc(alt)}</span>`;
  };
}

/** A relative `href` written in the file at `source.path`, as the URL `source.url` shows it at. */
export function atSource(href, source) {
  const [path, ...fragment] = href.split("#");
  const dir = source.path.includes("/") ? source.path.slice(0, source.path.lastIndexOf("/")) : "";
  const out = [];
  for (const part of `${dir}/${path}`.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (!out.length) return null; // above the repository: nothing there to show
      out.pop();
    } else out.push(part);
  }
  return `${source.url}${out.join("/")}${fragment.length ? `#${fragment.join("#")}` : ""}`;
}

const cache = new Map();

// A field's value, unlike a body, is often a bare URL (a source, a pull request): `linkify` links a
// full http(s) URL there, through the same external-link rule as a body's links. Only a full URL:
// a bare domain or a path in prose stays text.
function parser(schemes, { linkify = false } = {}) {
  const key = `${linkify}|${schemes.join(",")}`;
  if (!cache.has(key)) {
    const md = new MarkdownIt({ html: true, linkify });
    if (linkify) md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });
    linkBareCodes(md, schemes);
    escapeHtml(md);
    rewriteLinks(md);
    cache.set(key, md);
  }
  return cache.get(key);
}

/**
 * A body as HTML, with bare codes of `schemes` linked. `source` ({path, url}) is where the body was
 * written and where its repository shows a file, for a link to a file the site does not publish.
 * With `html`, the output holds the text's own HTML: only safe-html.js asks for it.
 */
export const renderMarkdown = (text, schemes, source = null, { html = false } = {}) => parser(schemes).render(text, { html, ...(source ? { source } : {}) });

const isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

// One record (an object in frontmatter, such as a `history` entry) as a list item: its last value, when
// it is text, as inline markdown, led by its other values in the order written. A record is written
// with its prose last (`note`, `reason`); no key is named, so any record reads.
function recordItem(record, schemes) {
  const md = parser(schemes);
  const plain = (v) => md.utils.escapeHtml(typeof v === "object" && v !== null ? JSON.stringify(v) : String(v));
  const entries = Object.values(record);
  const text = typeof entries.at(-1) === "string" && entries.length > 1 ? entries.at(-1) : null;
  const meta = (text === null ? entries : entries.slice(0, -1)).filter((v) => v !== null && v !== "").map(plain).join(" · ");
  const body = text === null ? "" : parser(schemes, { linkify: true }).renderInline(text, {});
  return `<li>${meta ? `<span class="record-meta">${meta}</span>${body ? " " : ""}` : ""}${body}</li>`;
}

/**
 * A frontmatter value as HTML: a string as inline markdown, a list as its items rendered and
 * comma-separated, a record or a list of records as a list (recordItem), anything else as escaped text.
 */
export function renderField(value, schemes) {
  if (typeof value === "string") return parser(schemes, { linkify: true }).renderInline(value, {});
  const records = isRecord(value) ? [value] : Array.isArray(value) && value.length && value.every(isRecord) ? value : null;
  if (records) return `<ol class="records">${records.map((r) => recordItem(r, schemes)).join("")}</ol>`;
  if (Array.isArray(value)) return value.map((v) => renderField(v, schemes)).join(", ");
  const md = parser(schemes);
  return md.utils.escapeHtml(typeof value === "object" && value !== null ? JSON.stringify(value) : String(value));
}
