// scripts/build-bm25.mjs
// Build the keyword (BM25) index into the search directory, with
// src/core/bm25.js: the functions the browser queries with. Run after
// mantle.search.index, which writes the corpus (cleaned text in doc-index
// order) and the directory's codes.json.
//
//   node scripts/build-bm25.mjs [--corpus build/corpus.json] [--out site/search] [--shards 1024]
//
// Writes bm25.bin (the shards), bm25.json (N, avgdl, k1, b, the shard
// offsets) and bm25-lengths.bin (uint32 terms per doc).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { build } from "../src/core/bm25.js";

export function buildBm25(corpusPath, out, shards = 1024) {
  const corpus = JSON.parse(readFileSync(corpusPath));
  const codes = JSON.parse(readFileSync(join(out, "codes.json")));
  if (corpus.some((r, i) => r.code !== codes.codes[i])) throw new Error(`${corpusPath} is not in ${out}/codes.json's order: rerun mantle.search.index`);
  const t0 = performance.now();
  const built = build(corpus.map((r) => `${r.title}\n${r.body}`), { shards });
  const { bin, meta, lengths, postings } = built;
  writeFileSync(join(out, "bm25.bin"), bin);
  writeFileSync(join(out, "bm25-lengths.bin"), new Uint8Array(lengths.buffer));
  writeFileSync(join(out, "bm25.json"), JSON.stringify(meta));
  const sizes = meta.offsets.slice(1).map((o, k) => o - meta.offsets[k]);
  console.log(`${meta.terms} terms, ${[...postings.values()].reduce((a, p) => a + p.docs.length, 0)} postings, ` +
    `${bin.length} bytes in ${shards} shards (largest ${Math.max(...sizes)}), ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  return { corpus, codes, ...built };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({ options: {
    corpus: { type: "string", default: "build/corpus.json" },
    out: { type: "string", default: "site/search" },
    shards: { type: "string", default: "1024" },
  } });
  buildBm25(values.corpus, values.out, Number(values.shards));
}
