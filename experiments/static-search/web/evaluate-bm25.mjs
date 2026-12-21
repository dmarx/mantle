// experiments/static-search/web/evaluate-bm25.mjs
// Is this BM25 as good as the one the spike measured (bm25s with
// PyStemmer, whole documents)? The same two known-item sets as
// evaluate.py: titles searched against bodies with titles left out, and
// paraphrases against title and body. Prints MRR@10, R@1, R@10 next to
// bm25s's, from ../out/metrics.json.
//
//   node evaluate-bm25.mjs        # after write_corpus.py (out/corpus.json, out/title-set.json)
import { readFileSync } from "node:fs";
import { build, queryTerms, score } from "../../../src/core/bm25.js";
import { order } from "../../../src/core/rank.js";

const at = (p) => new URL(p, import.meta.url);
const corpus = JSON.parse(readFileSync(at("../out/corpus.json")));
const sets = {
  title: { items: JSON.parse(readFileSync(at("../out/title-set.json"))), withTitle: false },
  paraphrase: { items: JSON.parse(readFileSync(at("../queries.json"))).queries, withTitle: true },
};
const prior = JSON.parse(readFileSync(at("../out/metrics.json"))).filter((m) => m.unit === "doc" && m.method === "bm25");
const where = new Map(corpus.map((r, i) => [r.code, i]));
console.log("| set | n | MRR@10 | R@1 | R@10 | bm25s MRR@10 (R@10) |\n|---|---|---|---|---|---|");
for (const [name, { items, withTitle }] of Object.entries(sets)) {
  const { meta, lengths, postings } = build(corpus.map((r) => (withTitle ? `${r.title}\n${r.body}` : r.body)), { shards: 1 });
  let rr = 0, r1 = 0, r10 = 0;
  for (const [code, q] of items) {
    const s = score(queryTerms(q).map((t) => postings.get(t)).filter(Boolean), lengths, meta);
    const rank = [...order(s).slice(0, 10)].indexOf(where.get(code)) + 1;
    if (rank) { rr += 1 / rank; r10 += 1; if (rank === 1) r1 += 1; }
  }
  const n = items.length;
  const p = prior.find((m) => m.set === name);
  console.log(`| ${name} | ${n} | ${(rr / n).toFixed(3)} | ${(r1 / n).toFixed(3)} | ${(r10 / n).toFixed(3)} | ${p ? `${p["mrr@10"]} (${p["r@10"]})` : "—"} |`);
}
