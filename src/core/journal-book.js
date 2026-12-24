// src/core/journal-book.js
/**
 * A journal's books and its index, the pages luria's `index` wrote for a journal (luria journal.py and its
 * book templates): one book per period, oldest entry first, and an index with the current book's entries on
 * top. The shape is luria's model, the same in every record, so it is a layout here and not a record's SQL
 * (ADR-026). Pure: entries in, markdown out, the stamp and link rebasing the caller's.
 *
 * An entry is {created (ISO 8601), title, body, tags, path}. A journal is {name, title, blurb, granularity,
 * dir}. `created` is read as written, never through a Date, so no time zone moves an entry between books.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];

/** The parts of an ISO timestamp, as written. */
function parts(created) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(created);
  if (!m) throw new Error(`journal entry: \`created\` ${JSON.stringify(created)} is not an ISO 8601 timestamp`);
  const [, y, mo, d, h = "00", mi = "00", s = "00"] = m;
  return { y, mo, d, h, mi, s };
}

const KEYS = { year: (p) => p.y, month: (p) => `${p.y}-${p.mo}`, day: (p) => `${p.y}-${p.mo}-${p.d}` };
const LABELS = { year: (p) => p.y, month: (p) => `${MONTHS[+p.mo - 1]} ${p.y}`,
  day: (p) => `${+p.d} ${MONTHS[+p.mo - 1]} ${p.y}` };

const keyOf = (journal, created) => {
  const key = KEYS[journal.granularity];
  if (!key) throw new Error(`journal ${journal.name}: granularity ${journal.granularity} is none of year, month, day`);
  return key(parts(created));
};
const labelOf = (journal, created) => LABELS[journal.granularity](parts(created));
/** `5 Dec 12:00`: the contents list's stamp. */
const stamp = (created) => { const p = parts(created); return `${+p.d} ${MONTHS[+p.mo - 1].slice(0, 3)} ${p.h}:${p.mi}`; };
/** `2026-12-05 12:00:00`: the section's. */
const full = (created) => { const p = parts(created); return `${p.y}-${p.mo}-${p.d} ${p.h}:${p.mi}:${p.s}`; };
/** `20261205120000`: the entry's durable anchor, keyed to its timestamp, never its title. */
const anchor = (created) => { const p = parts(created); return `${p.y}${p.mo}${p.d}${p.h}${p.mi}${p.s}`; };

/** A heading's anchor, as github-slugger (and luria's slugs.py) make it, repeats disambiguated per document. */
export class Slugger {
  constructor() { this.seen = new Map(); }
  slug(heading) {
    const base = heading.replace(/<[^>]+>/g, "").trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\s-]/gu, "")
      .replace(/ /g, "-");
    let result = base;
    // The counter is reread each time round: "Notes", "Notes 1", "Notes" again collides with a taken slug.
    while (this.seen.has(result)) {
      this.seen.set(base, this.seen.get(base) + 1);
      result = `${base}-${this.seen.get(base)}`;
    }
    this.seen.set(result, 0);
    return result;
  }
}

/** Every heading's text, in order, fenced blocks skipped (a fence is closed only by one as long). */
export function headings(text) {
  const out = [];
  let fence = null;
  for (const line of text.split("\n")) {
    const f = /^(\s*)(`{3,}|~{3,})/.exec(line);
    if (f) {
      if (fence === null) fence = f[2];
      else if (f[2][0] === fence[0] && f[2].length >= fence.length) fence = null;
      continue;
    }
    const h = fence === null && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) out.push(h[1]);
  }
  return out;
}

/** `{key: entries}`, books oldest first and each book's entries oldest first, ties broken by path. */
export function books(journal, entries) {
  const sorted = [...entries].sort((a, b) => (a.created < b.created ? -1 : a.created > b.created ? 1
    : a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const out = {};
  for (const e of sorted) (out[keyOf(journal, e.created)] ??= []).push(e);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

const heading = (journal, filed) => `# ${journal.title} — ${labelOf(journal, filed[0].created)}\n\n## Contents\n`;
const section = (e, body) => `---\n\n<a id="${anchor(e.created)}"></a>\n\n## ${e.title}\n\n` +
  `*${full(e.created)}${(e.tags ?? []).map((t) => ` · ${t}`).join("")}*\n\n${body}\n`;

/** Each entry's heading slug in one book: computed over the whole book in order, bodies included. */
function slugs(journal, filed, bodies) {
  const slugger = new Slugger();
  for (const h of headings(heading(journal, filed))) slugger.slug(h);
  return filed.map((e, i) => headings(section(e, bodies[i])).map((h) => slugger.slug(h))[0]);
}

/** One book's markdown, below its stamp. `link(body, entry)` rebases an entry's body for the book's frame. */
export function bookText(journal, filed, link = (body) => body) {
  const bodies = filed.map((e) => link(e.body.trim(), e));
  const anchors = slugs(journal, filed, bodies);
  const n = filed.length;
  return `# ${journal.title} — ${labelOf(journal, filed[0].created)}\n\n${n} entr${n === 1 ? "y" : "ies"}. ` +
    `[All books](README.md).\n\n## Contents\n\n` +
    filed.map((e, i) => `- [${stamp(e.created)} — ${e.title}](#${anchors[i]})\n`).join("") + "\n" +
    filed.map((e, i) => section(e, bodies[i])).join("\n");
}

/** The journal's front page, below its stamp: the current book's entries, newest first, then the shelf. */
export function indexText(journal, grouped, link = (body) => body) {
  const lines = [`# ${journal.title}`, ""];
  if (journal.blurb) lines.push(journal.blurb, "");
  const keys = Object.keys(grouped);
  if (!keys.length) return [...lines, "Nothing filed yet.", ""].join("\n");
  const latest = keys.reduce((a, b) => (a > b ? a : b));
  const current = grouped[latest];
  lines.push(`## Currently — [${labelOf(journal, current[0].created)}](${latest}.md)`, "");
  const anchors = slugs(journal, current, current.map((e) => link(e.body.trim(), e)));
  for (let i = current.length - 1; i >= 0; i--) {
    lines.push(`- [${stamp(current[i].created)} — ${current[i].title}](${latest}.md#${anchors[i]})`);
  }
  lines.push("");
  const total = keys.reduce((n, k) => n + grouped[k].length, 0);
  lines.push("## All books", "", `${total} entr${total === 1 ? "y" : "ies"} across ${keys.length} ` +
    `book${keys.length === 1 ? "" : "s"}, newest first.`, "", "| Book | Entries | First | Last |", "|---|--:|---|---|");
  for (const k of [...keys].sort().reverse()) {
    const filed = grouped[k];
    lines.push(`| [${k}](${k}.md) | ${filed.length} | ${full(filed[0].created).slice(0, 10)} ` +
      `| ${full(filed.at(-1).created).slice(0, 10)} |`);
  }
  lines.push("");
  return lines.join("\n");
}
