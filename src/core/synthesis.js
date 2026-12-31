// src/core/synthesis.js
// An answer written from search results by a small language model in the
// visitor's browser: what it is given, and what is made of what it writes.
// Pure; ../synthesis.js uses it, and so does experiments/browser-synthesis,
// so what was measured is what the page does.

/** How many results the model reads, and the most characters of each. */
export const SOURCES = 5;
export const SOURCE_CHARS = 1100;

/** Markdown links as their text, and white space as single spaces: a link's target is noise to the model. */
const plain = (text) => String(text ?? "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();

/** Text cut at the last sentence that fits in `max`, or at the last word when no sentence does. */
export function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "));
  if (sentence > max / 2) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1))}…`;
}

/**
 * A document as the model reads it: what its `fields` say, in their order (views.yaml `search.synthesis`),
 * else the start of its body. The fields are the short account a record already keeps of a document, where
 * bodies run to thousands of words.
 */
export function sourceOf({ code, title, frontmatter, body }, fields) {
  const said = fields.map((f) => plain(frontmatter[f])).filter(Boolean);
  const text = said.length ? said.map((s) => (/[.!?]$/.test(s) ? s : `${s}.`)).join(" ") : plain(body.replace(/<!--[\s\S]*?-->/g, "").replace(/^#+ .*$/gm, ""));
  return { code, title: plain(title), text: clip(text, SOURCE_CHARS) };
}

const SYSTEM = "You explain a research record to a curious reader. You are given a question and numbered notes from the record. "
  + "Write one short paragraph of three to five plain sentences that answers the question using only the notes. "
  + "Explain the ideas in everyday words; do not copy the notes' jargon or describe the notes themselves. "
  + "End each sentence with the number of the note it comes from, like [2]. "
  + "If the notes do not answer the question, write only: The record does not answer this.";

/** The chat the model is given for a question and its sources. */
export function messages(question, sources) {
  const notes = sources.map((s, i) => `[${i + 1}] ${s.title}\n${s.text}`).join("\n\n");
  return [{ role: "system", content: SYSTEM }, { role: "user", content: `Notes:\n\n${notes}\n\nQuestion: ${question}` }];
}

/**
 * An answer as parts: strings, and `{n, code}` where it cites a source. A number no source has is
 * `{n, code: null}`, so the page can show that the model made it up. Any reasoning a model shows is dropped.
 */
export function parts(answer, sources) {
  const text = answer.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
  const out = [];
  let at = 0;
  for (const m of text.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    for (const n of m[1].split(",").map(Number)) out.push({ n, code: sources[n - 1]?.code ?? null });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
