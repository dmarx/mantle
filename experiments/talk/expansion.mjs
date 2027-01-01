// experiments/talk/expansion.mjs
// What the model's searches add to the reader's own words, without running
// the model: ../static-search/queries.json's paraphrases, each describing
// one document, with the searches the model made of them (results/queries.json),
// run as a turn runs them (src/talk/turn.js). Counts how often the document
// is found, found or linked, and among the passages given to the model.
//
//   node expansion.mjs            about two minutes over nucleation's site
import { readFileSync } from "node:fs";
import { openRecord } from "../../src/mcp/record.js";
import { openSource } from "../../src/mcp/source.js";
import { explore, isolate } from "../../src/talk/turn.js";

const { told, shown } = JSON.parse(readFileSync(new URL("results/queries.json", import.meta.url)));
const source = openSource(process.env.RECORD ?? "https://dmarx.github.io/nucleation/");
const record = openRecord(source);
const { embed } = await (await source.snapshot()).searcher();
const own = Object.fromEntries(Object.entries(shown).map(([code, asked]) => [code, asked.slice(0, 1)]));
console.log("| searches | queries | found | found or linked | in the passages used | documents read |\n|---|---|---|---|---|---|");
for (const [name, set] of Object.entries({ "the reader's words alone": own, "and the model's, told how": told, "and the model's, shown how": shown })) {
  const sum = { found: 0, linked: 0, used: 0, read: 0 };
  const rows = Object.entries(set);
  for (const [code, asked] of rows) {
    const { found, linked } = await explore(record, asked);
    const has = (docs) => Number(docs.some((d) => d.code === code));
    sum.found += has(found);
    sum.linked += has([...found, ...linked]);
    sum.used += has(await isolate(record, embed, [...found, ...linked], asked, { fields: ["statement", "summary"] }));
    sum.read += found.length + linked.length;
  }
  if (!sum.found) throw new Error("no target was found at all: this measured nothing (DP-009)");
  const mean = (x, d = 3) => (x / rows.length).toFixed(d);
  console.log(`| ${name} | ${rows.length} | ${mean(sum.found)} | ${mean(sum.linked)} | ${mean(sum.used)} | ${mean(sum.read, 1)} |`);
}
process.exit(0); // DuckDB's worker would keep Node running
