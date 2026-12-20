// experiments/static-search/web/build-bm25.mjs
// Build the keyword (BM25) index into data/, with src/core/bm25.js: the
// functions the browser queries with. Run after build_site.py, which
// writes ../out/corpus.json (cleaned text in doc-index order) and data/.
//
//   node build-bm25.mjs [--shards 1024]
//
// Writes data/bm25.bin (the shards), data/bm25.json (N, avgdl, k1, b, the
// shard offsets) and data/bm25-lengths.bin (uint32 terms per doc), then
// ../out/expected-bm25.json: searches answered from the postings in memory,
// which the site must reproduce from the shards it fetches (check.mjs).
import { readFileSync, writeFileSync } from "node:fs";
import { build, queryTerms, score } from "./src/core/bm25.js";
import { graph, order, within } from "./src/core/rank.js";

const at = (p) => new URL(p, import.meta.url);
const arg = process.argv.indexOf("--shards");
const shards = arg > 0 ? Number(process.argv[arg + 1]) : 1024;
const corpus = JSON.parse(readFileSync(at("../out/corpus.json")));
const codes = JSON.parse(readFileSync(at("data/codes.json")));
if (corpus.some((r, i) => r.code !== codes.codes[i])) throw new Error("out/corpus.json is not in data/codes.json's order: rerun build_site.py");

const t0 = performance.now();
const { bin, meta, lengths, postings } = build(corpus.map((r) => `${r.title}\n${r.body}`), { shards });
writeFileSync(at("data/bm25.bin"), bin);
writeFileSync(at("data/bm25-lengths.bin"), new Uint8Array(lengths.buffer));
writeFileSync(at("data/bm25.json"), JSON.stringify(meta));
const sizes = meta.offsets.slice(1).map((o, k) => o - meta.offsets[k]);
console.log(`${meta.terms} terms, ${[...postings.values()].reduce((a, p) => a + p.docs.length, 0)} postings, ` +
  `${bin.length} bytes in ${shards} shards (largest ${Math.max(...sizes)}), ${((performance.now() - t0) / 1000).toFixed(1)} s`);

// The expected answers, from the postings in memory.
const edges = new Uint32Array(readFileSync(at("data/edges.bin")).buffer.slice(0));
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
