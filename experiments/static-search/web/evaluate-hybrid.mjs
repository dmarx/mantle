// experiments/static-search/web/evaluate-hybrid.mjs
// The page's three search engines on the paraphrase set (../queries.json):
// each query describes one document without its title's words, and the
// score is where that document comes. Runs src/search.js itself against a
// published site, so it measures what a reader gets.
//
//   node evaluate-hybrid.mjs [https://dmarx.github.io/nucleation/search/]
import { readFileSync } from "node:fs";
import { ENGINES, connect } from "../../../src/search.js";

const base = process.argv[2] ?? "https://dmarx.github.io/nucleation/search/";
const { queries } = JSON.parse(readFileSync(new URL("../queries.json", import.meta.url)));
const search = await connect(base);
await search.preload();
const ranks = {};
for (const engine of Object.keys(ENGINES)) {
  ranks[engine] = await Promise.all(queries.map(async ([code, q]) => {
    const { results } = await search.search({ engine, q, size: 10 });
    return results.findIndex(([c]) => c === code) + 1; // 0: not in the first ten
  }));
}
if (!Object.values(ranks).flat().some(Boolean)) throw new Error("no engine found any target: this measured nothing (DP-009)");
const mean = (xs) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3);
console.log(`${base}: ${search.manifest.docs} documents, ${queries.length} queries\n`);
console.log("| engine | MRR@10 | R@1 | R@10 |\n|---|---|---|---|");
for (const [engine, r] of Object.entries(ranks)) {
  console.log(`| ${engine} | ${mean(r.map((x) => (x ? 1 / x : 0)))} | ${mean(r.map((x) => Number(x === 1)))} | ${mean(r.map((x) => Number(x > 0)))} |`);
}
const only = (a, b) => ranks[a].filter((x, i) => x && !ranks[b][i]).length;
console.log(`\nfound in the first ten by hybrid and not by blink8m: ${only("hybrid", "blink8m")}, the reverse: ${only("blink8m", "hybrid")}`);
console.log(`found in the first ten by hybrid and not by bm25: ${only("hybrid", "bm25")}, the reverse: ${only("bm25", "hybrid")}`);
