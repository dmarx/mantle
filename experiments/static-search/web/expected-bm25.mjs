// experiments/static-search/web/expected-bm25.mjs
// The answers the site's BM25 search must give on nucleation's record:
// searches answered from the postings in memory, which the site must
// reproduce from the shards it fetches (scripts/check-search.mjs). Builds
// the index (scripts/build-bm25.mjs) to have the postings.
//
//   node web/expected-bm25.mjs [--corpus out/corpus.json] [--out ../../site/search]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { buildBm25 } from "../../../scripts/build-bm25.mjs";
import { queryTerms, score } from "../../../src/core/bm25.js";
import { graph, order, within } from "../../../src/core/rank.js";

const at = (p) => new URL(p, import.meta.url).pathname;
const { values } = parseArgs({ options: {
  corpus: { type: "string", default: at("../out/corpus.json") },
  out: { type: "string", default: at("../../../site/search") },
} });
const { corpus, codes, meta, lengths, postings } = buildBm25(values.corpus, values.out);
const edges = new Uint32Array(readFileSync(join(values.out, "edges.bin")).buffer.slice(0));
const links = graph(edges, codes.codes.length);
const index = new Map(codes.codes.map((c, i) => [c, i]));
function search({ q, scheme = null, near = null, hops = 2, page = 1, size = 10 }) {
  const ids = queryTerms(q);
  if (!ids.length) return { ids, total: 0, results: [] };
  const s = score(ids.map((t) => postings.get(t)).filter(Boolean), lengths, meta);
  let keep = null;
  if (scheme) keep = Uint8Array.from(codes.scheme, (x) => (x === codes.schemes.indexOf(scheme) ? 1 : 0));
  if (near) {
    const m = within(links, index.get(near), hops);
    keep = keep ? keep.map((x, i) => x & m[i]) : m;
  }
  const ranked = order(s, keep);
  const shown = [...ranked.slice((page - 1) * size, page * size)];
  return { ids, total: ranked.length, results: shown.map((d) => [corpus[d].code, corpus[d].title, s[d]]) };
}
const para = JSON.parse(readFileSync(at("../queries.json"))).queries.map(([, q]) => q);
const titles = JSON.parse(readFileSync(at("../out/title-set.json"))).slice(0, 100).map(([, q]) => q);
const cases = [...para, ...titles, "", "a", "the of and", "xqzzyqxqzzyq", "Ünïcödé émigré", "ADR-065", "paste pasted",
  "preferential attachment"].map((q) => ({ q }));
for (const q of para.slice(0, 6)) {
  cases.push({ q, page: 3 }, { q, page: 400 }, { q, scheme: "CLAIM" }, { q, near: "ADR-065", hops: 2 },
    { q, scheme: "LIT", page: 2 }, { q, near: "LIT-1676", hops: 1 });
}
const expected = cases.map((c) => ({ options: { ...c, engine: "bm25" }, ...search(c) }));
writeFileSync(at("../out/expected-bm25.json"), JSON.stringify(expected) + "\n");
console.log(`${expected.length} expected searches -> out/expected-bm25.json`);
