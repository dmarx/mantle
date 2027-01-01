// src/talk/turn.js
// One turn of a conversation with the record. The model turns what the
// reader said into searches; the record's own tools (src/mcp/record.js,
// the ones an agent is given over MCP) run them and look around what they
// find; all of it is read, and the passages that bear on the question are
// isolated and packed; the model says whether they answer it, and if they
// do, answers from them. `answer` is null when they don't.
//
// `record` is an openRecord, `embed` its search's, and `write(chat,
// {tokens, onText})` the model, resolving to its text. `on(step)` is told
// of each step as it ends, so the page can show how an answer was reached.
import { asRead, pack, passagesOf, rankPassages } from "./passages.js";
import { answering, expansion, judging, queriesFrom, refused } from "./prompts.js";

const LEAD = 10; // results kept of the search that says best what the reader asked
const EXTRA = 3; // results each other search may add to them
const LINKED = 3; // documents kept of those linked to each search's best result
const WEIGHT = 3; // how many times over the lead search counts in ranking passages
const K = 60; // as core/rank.js's fuse

/** Several ranked lists of {code, title} as one, by reciprocal rank: a list here is a page, not every document. */
export function merge(lists) {
  const held = new Map();
  for (const list of lists) {
    list.forEach((r, i) => {
      const at = held.get(r.code) ?? { code: r.code, title: r.title, score: 0 };
      at.score += 1 / (K + i + 1);
      held.set(r.code, at);
    });
  }
  return [...held.values()].sort((a, b) => b.score - a.score);
}

/** The record's results for every query, searched at once, by meaning and by keyword: a list for each. */
const searches = (record, queries, opts = {}) => Promise.all(queries.map(async (query) =>
  (await record.search({ query, engine: "hybrid", size: LEAD, ...opts })).results.map(({ code, title }) => ({ code, title }))));

/**
 * The lead list whole, then the best of each other that it lacks. Not fused: what the model guesses at
 * reaches documents the reader's words miss, and fused with equal say it pushes out more than it brings
 * in (experiments/talk/README.md).
 */
export function gather(lists, lead = 0) {
  const held = new Map(lists[lead].map((d) => [d.code, d]));
  lists.forEach((list, i) => {
    if (i !== lead) for (const d of list.filter((x) => !held.has(x.code)).slice(0, EXTRA)) held.set(d.code, d);
  });
  return [...held.values()];
}

/**
 * What is linked to `seeds` and bears on the queries, each with the results it is linked to and how the
 * link reads from it: [{code, title, via: [{n, code, reading}]}], `n` the result's number among `found`.
 */
async function around(record, queries, found, seeds) {
  const seen = new Set(found.map((f) => f.code));
  const linked = new Map();
  const near = await Promise.all(seeds.map(async (s) => {
    const [ranked, { links }] = await Promise.all([searches(record, queries, { near: s.code, hops: 1 }).then(merge), record.links({ code: s.code })]);
    return { ranked: ranked.filter((r) => !seen.has(r.code)).slice(0, LINKED), links };
  }));
  near.forEach(({ ranked, links }, i) => {
    for (const r of ranked) {
      const link = links.find((l) => l.code === r.code);
      const held = linked.get(r.code) ?? { code: r.code, title: r.title, via: [] };
      held.via.push({ n: found.indexOf(seeds[i]) + 1, code: seeds[i].code, reading: link ? link.reading ?? link.relation : null });
      linked.set(r.code, held);
    }
  });
  return [...linked.values()];
}

/** What the queries find, and what is linked to the best of it. */
export async function explore(record, queries, lead = 0) {
  const lists = await searches(record, queries);
  const found = gather(lists, lead);
  const best = new Set(lists.map((l) => l[0]?.code));
  return { found, linked: await around(record, queries, found, found.filter((f) => best.has(f.code))) };
}

/** The passages of `documents` that bear on the queries, the lead one above all, packed into the room the model has. */
export async function isolate(record, embed, documents, queries, { lead = 0, fields = [] } = {}) {
  const read = await Promise.all(documents.map(({ code }) => record.show({ code })));
  const passages = read.flatMap((d) => passagesOf(d, fields));
  const asked = [...Array(WEIGHT - 1).fill(queries[lead]), ...queries];
  const vectors = await embed([...passages.map(asRead), ...asked]);
  return pack(rankPassages(passages, asked, { vectors: vectors.slice(0, passages.length), asked: vectors.slice(passages.length) }));
}

export async function turn({ question, history = [], record, embed, write, fields = [], on = () => {}, stopped = () => false }) {
  const halt = () => { if (stopped()) throw new Stopped(); };
  const queries = queriesFrom(await write(expansion(question, history), { tokens: 120 }), question);
  halt();
  on({ step: "searches", queries });

  // The reader's own words lead, until they lean on what was said before: then the model's first line, which spells it out.
  const lead = history.length && queries.length > 1 ? 1 : 0;
  const meant = queries[lead];
  const { found, linked } = await explore(record, queries, lead);
  halt();
  on({ step: "found", found, linked });

  const sources = found.length ? await isolate(record, embed, [...found, ...linked], queries, { lead, fields }) : [];
  halt();
  on({ step: "sources", sources, read: found.length + linked.length });

  const silent = !sources.length || refused(await write(judging(meant, sources), { tokens: 4 }));
  halt();
  const made = { question, meant, queries, found, linked, sources };
  return { ...made, answer: silent ? null : await answerFrom(made, { history, write, on }) };
}

/** The answer a turn's sources give: also what a reader gets who asks for it though the model said they don't. */
export const answerFrom = ({ question, meant, sources }, { history = [], write, on = () => {} }) =>
  write(answering(question, sources, { history, meant }), { tokens: 400, onText: (text) => on({ step: "text", text }) });

export class Stopped extends Error { constructor() { super("stopped"); } }
