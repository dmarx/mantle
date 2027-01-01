// src/talk/prompts.js
// What the language model is asked in a turn of a conversation with the
// record, and how what it writes is read: searches for what the reader
// means, whether what was read says it, and the answer. Pure.
import { clip } from "./passages.js";

export const QUERIES = 3; // most searches the model may add to the reader's own words
export const SILENT = "The record does not seem to say.";
const PAST = 2; // turns of the conversation it is reminded of
const PAST_ANSWER = 700; // characters of each past answer

/** A model's text without any reasoning it showed. */
const said = (text) => text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

/**
 * The conversation so far, as chat messages: the last few turns, their citations taken out. A turn that
 * got no answer is left out of it: reminded of a refusal, the model searches for the refusal.
 */
function past(history) {
  return history.filter((h) => h.answer).slice(-PAST).flatMap(({ question, answer }) => [
    { role: "user", content: question },
    { role: "assistant", content: clip(said(answer).replace(/\s*\[\d+(?:\s*,\s*\d+)*\]/g, ""), PAST_ANSWER) }]);
}
const transcript = (history) => history.slice(-PAST).flatMap((h) => [`Reader: ${h.question}`, ...past([h]).slice(1).map((m) => `Answer: ${m.content}`)]).join("\n");

// Shown by example: told the same in words alone, the model rephrases the message four times
// (experiments/talk/README.md).
const EXPAND = `You turn a reader's message into searches of a research record. Write exactly three lines and nothing else.
Line 1: the message as a question that makes sense on its own, with "it" or "that" replaced by what the conversation was about.
Line 2: the technical names a specialist would use for what the message describes, separated by commas.
Line 3: one sentence answering it, as a specialist's note would put it.

Example message: why do people remember the start and end of a list best?
Why are the first and last items of a list remembered better than the middle ones?
serial position effect, primacy effect, recency effect, free recall
Early items are rehearsed into long-term memory and late items are still held in working memory, so recall is best at both ends of a list.

Example message, after a conversation about the paradox of thrift: does it happen in real life?
Does the paradox of thrift happen in real recessions?
paradox of thrift, demand shock, precautionary saving, aggregate demand
When all households save more at once in a recession, total income falls, so saving as a whole may not rise.`;

/** The chat that asks for searches. */
export function expansion(question, history = []) {
  const before = history.length ? `The conversation so far:\n${transcript(history)}\n\n` : "";
  return [{ role: "system", content: EXPAND }, { role: "user", content: `${before}The reader's message: ${question}` }];
}

/** The searches to run: the reader's own words, then the model's lines, without labels, marks or repeats. */
export function queriesFrom(text, question) {
  const lines = said(text).split("\n").map((l) => l.trim()
    .replace(/^(?:[-*•]|\d+[.):])\s*/, "").replace(/^\**(?:first|second|third|fourth)\**\s*:\**\s*/i, "")
    .replace(/^["'“]|["'”]$/g, "").replace(/\*\*/g, "").trim()).filter((l) => l.length > 2);
  const out = [question.trim()];
  for (const l of lines) if (out.length <= QUERIES && !out.some((o) => o.toLowerCase() === l.toLowerCase())) out.push(clip(l, 300));
  return out;
}

const sourcesText = (sources) => `Sources:\n\n${sources.map((s, i) =>
  `[${i + 1}] ${s.title}\n${s.passages.map((p) => (p.heading ? `${p.heading}: ${p.text}` : p.text)).join("\n")}`).join("\n\n")}`;

/**
 * The chat that asks whether the sources say what was asked, before anything is written from them. Asked
 * to answer and to refuse at once, the model refuses what it just answered, or invents an answer.
 */
export const judging = (question, sources) => [{ role: "user",
  content: `${sourcesText(sources)}\n\nDo any of these sources say what this question asks for? Question: ${question}\n\nAnswer yes or no.` }];

/** Whether the judge said no. Anything else lets the answer be written: the reader sees what it cites. */
export const refused = (text) => /^\W*no\b/i.test(said(text));

const ANSWER = `You answer a curious reader's message from numbered sources, which are passages of a research record.
- Start with the answer itself, in everyday words. Write one or two short paragraphs of plain sentences.
- Use only what the sources say, and only the sources that are about what the message asks. Leave the others out.
- Do not write about the sources themselves, or about what they do not say.
- End every sentence with the number of the source it comes from, like this: Cats purr when they are content [2].`;

/** The chat that asks for the answer. `meant` is the message made to stand on its own, where it didn't. */
export function answering(question, sources, { history = [], meant = question } = {}) {
  const message = meant === question ? question : `${question}\n(That is: ${meant})`;
  return [{ role: "system", content: ANSWER }, ...past(history),
    { role: "user", content: `${sourcesText(sources)}\n\nMessage: ${message}\n\nEnd every sentence with its source number in brackets.` }];
}

/**
 * An answer as parts: strings, and `{n, code}` where it cites a source. A number no source has is
 * `{n, code: null}`, so the page can show that the model made it up.
 */
export function parts(answer, sources) {
  const text = said(answer);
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
