// src/talk/passages.js
// The relevant parts of the documents a turn reads: each document cut into
// passages, every passage ranked against the turn's queries by meaning and
// by keyword, and the best packed into the room the model has. Pure: the
// vectors come from the caller (src/search.js's `embed`).
import { build, queryTerms, score } from "../core/bm25.js";
import { fuse } from "../core/rank.js";

// Many short passages from many documents, not a few long ones: the document that answers is likelier to be
// among them (experiments/talk/README.md).
export const PASSAGE = 500; // most characters of a passage
export const ROOM = 4500; // most characters of passages in one turn
export const PER_DOCUMENT = 2; // most passages from one document
export const DOCUMENTS = 10; // most documents quoted

/** Markdown as plain prose: no comments, link targets, emphasis marks or table rules. */
export const plain = (text) => String(text ?? "")
  .replace(/<!--[\s\S]*?-->/g, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/\*\*|__|`/g, "").replace(/^[|\s:-]+$/gm, "").replace(/[ \t]+/g, " ").trim();

/** Text cut at the last sentence that fits in `max`, or at the last word when no sentence does. */
export function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf(".\n"));
  if (sentence > max / 2) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1))}…`;
}

/** Text in pieces of at most `max` characters, broken between sentences. */
function pieces(text, max) {
  const out = [];
  for (let rest = text; rest;) {
    const piece = clip(rest, max);
    const taken = piece.endsWith("…") && !rest.startsWith(piece) ? piece.length - 1 : piece.length;
    out.push(piece);
    rest = rest.slice(taken).trim();
  }
  return out;
}

/**
 * A document's passages, in order: what its `fields` say, then its body, paragraph by paragraph under
 * each heading, short paragraphs together. [{code, title, heading, text}]
 */
export function passagesOf({ code, title, frontmatter = {}, body = "" }, fields = []) {
  const out = [];
  const add = (heading, text) => {
    for (const t of pieces(text, PASSAGE)) out.push({ code, title: plain(title), heading, text: t });
  };
  for (const f of fields) {
    const said = plain([frontmatter[f] ?? []].flat().join(", "));
    if (said) add(null, said);
  }
  for (const section of body.replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*# [^\n]*\n/, "").split(/^(?=#{1,6}\s)/m)) {
    const [, head, rest] = section.match(/^(?:#{1,6}\s+([^\n]*)\n?)?([\s\S]*)$/);
    let held = "";
    for (const p of rest.split(/\n\s*\n/).map(plain).filter(Boolean)) {
      if (held && held.length + p.length + 1 > PASSAGE) { add(head ? plain(head) : null, held); held = ""; }
      held = held ? `${held}\n${p}` : p;
    }
    if (held) add(head ? plain(head) : null, held);
  }
  return out;
}

/** What a passage is ranked as: its document's title and its heading say what it is about. */
export const asRead = (p) => [p.title, p.heading, p.text].filter(Boolean).join("\n");

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/**
 * The passages, best first, for several queries at once: each query ranks them by meaning (`vectors`, one
 * per passage, and `asked`, one per query; either may hold nulls) and by keyword, and the ranks are fused.
 */
export function rankPassages(passages, queries, { vectors, asked }) {
  if (!passages.length) return [];
  const index = build(passages.map(asRead), { shards: 1 });
  const rankings = [];
  queries.forEach((q, i) => {
    const found = queryTerms(q).map((t) => index.postings.get(t)).filter(Boolean);
    if (found.length) rankings.push(score(found, index.lengths, index.meta));
    if (asked[i]) rankings.push(Float64Array.from(vectors, (v) => (v ? dot(v, asked[i]) : -Infinity)));
  });
  const s = rankings.length ? fuse(rankings) : new Float64Array(passages.length);
  return passages.map((p, i) => ({ ...p, score: s[i], at: i })).sort((a, b) => b.score - a.score || a.at - b.at);
}

/**
 * The best passages that fit, as numbered sources: [{code, title, passages: [{heading, text}]}], a
 * document's passages together and in its own order, documents in order of their best passage.
 */
export function pack(ranked, { room = ROOM, perDocument = PER_DOCUMENT, documents = DOCUMENTS } = {}) {
  const sources = new Map();
  let used = 0;
  for (const p of ranked) {
    const held = sources.get(p.code);
    if (held ? held.passages.length >= perDocument : sources.size >= documents) continue;
    if (used + p.text.length > room) continue;
    used += p.text.length;
    if (held) held.passages.push(p); else sources.set(p.code, { code: p.code, title: p.title, passages: [p] });
  }
  return [...sources.values()].map((s) => ({ ...s, passages: s.passages.sort((a, b) => a.at - b.at).map(({ heading, text }) => ({ heading, text })) }));
}
