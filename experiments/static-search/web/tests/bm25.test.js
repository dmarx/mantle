// experiments/static-search/web/tests/bm25.test.js
import { describe, expect, it } from "vitest";
import { build, fnv1a, idf, queryTerms, readShard, score, shardOf, terms } from "../src/core/bm25.js";

const DOCS = ["Cats chase mice.", "A cat sleeps; cats sleep a lot.", "Dogs bark at the mail carrier", "", "Ünïcödé émigrés émigré 1990s x_y"];

describe("bm25", () => {
  it("tokenizes letters and digits, two or more, lowercased and stemmed", () => {
    expect(terms("Cats chase MICE, a b 42")).toEqual(["cat", "chase", "mice", "42"]);
    expect(terms("Ünïcödé émigrés 1990s x_y")).toEqual(["ünïcödé", "émigré", "1990s"]);
    expect(queryTerms("cats cat CATS dog")).toEqual(["cat", "dog"]);
  });

  it("hashes as the shared FNV-1a vectors say", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
    expect(shardOf("a", 16)).toBe(0xe40c292c % 16);
  });

  it("writes shards that read back to every posting", () => {
    const { bin, meta, lengths, postings } = build(DOCS, { shards: 4 });
    expect([...lengths]).toEqual(DOCS.map((d) => terms(d).length));
    expect(meta.offsets).toHaveLength(5);
    expect(meta.offsets[4]).toBe(bin.length);
    let seen = 0;
    for (let k = 0; k < 4; k++) {
      const shard = readShard(bin.slice(meta.offsets[k], meta.offsets[k + 1]));
      for (const [term, p] of shard) {
        expect(shardOf(term, 4)).toBe(k);
        expect({ docs: [...p.docs], tfs: [...p.tfs] }).toEqual(postings.get(term));
        seen += 1;
      }
    }
    expect(seen).toBe(postings.size);
  });

  it("scores BM25 (Lucene's idf, no k1+1), unmatched docs unscored", () => {
    const { meta, lengths, postings } = build(DOCS, { shards: 4 });
    const p = postings.get("cat");
    const s = score([{ docs: Int32Array.from(p.docs), tfs: Int32Array.from(p.tfs) }], lengths, meta);
    const { k1, b, avgdl, docs: n } = meta;
    const w = Math.log(1 + (n - 2 + 0.5) / (2 + 0.5));
    expect(idf(n, 2)).toBe(w);
    expect(s[0]).toBeCloseTo(w * (1 / (1 + k1 * (1 - b + (b * 3) / avgdl))), 12);
    expect(s[1]).toBeCloseTo(w * (2 / (2 + k1 * (1 - b + (b * 5) / avgdl))), 12);
    expect(s[2]).toBe(-Infinity);
    expect(s[3]).toBe(-Infinity);
  });

  it("encodes large gaps and counts", () => {
    const many = Array.from({ length: 300 }, (_, i) => (i === 0 || i === 299 ? "rare " + "word ".repeat(200) : "other"));
    const { bin, meta, postings } = build(many, { shards: 1 });
    const back = readShard(bin.slice(meta.offsets[0], meta.offsets[1]));
    expect([...back.get("rare").docs]).toEqual([0, 299]);
    expect([...back.get("word").tfs]).toEqual([200, 200]);
    expect(postings.get("other").docs).toHaveLength(298);
  });
});
