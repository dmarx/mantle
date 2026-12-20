// experiments/static-search/web/src/core/bm25.js
// Keyword search: BM25 over whole documents. The index is built in Node
// (build-bm25.mjs) by these same functions the browser queries with, so
// a document's terms and a query's are made by one implementation.
// - A term is a run of two or more letters or digits (Unicode), lowercased,
//   then stemmed (porter2.js).
// - Scoring is Lucene's BM25, as bm25s computes it by default:
//   idf = ln(1 + (N - df + 0.5) / (df + 0.5)), and each matched term adds
//   idf * tf / (tf + k1 * (1 - b + b * len / avgdl)). A query's repeated
//   terms count once. A document matching no term is unscored (-Infinity),
//   as rank.js expects.
// - The postings are cut into `shards` by FNV-1a of the term, and a query
//   reads one shard per term. A shard is its terms in code-unit order, each
//   [varint utf8 length][utf8][varint df], then df x [varint doc gap][varint tf].
import { stem } from "./porter2.js";

const TOKEN = /[\p{L}\p{N}]{2,}/gu;

/** A text's terms, in order, repeats kept. */
export const terms = (text) => (text.toLowerCase().match(TOKEN) ?? []).map(stem).filter((t) => t.length >= 2);

/** A query's distinct terms, in first-seen order. */
export const queryTerms = (q) => [...new Set(terms(q ?? ""))];

/** 32-bit FNV-1a over UTF-8. */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h >>> 0;
}
export const shardOf = (term, shards) => fnv1a(term) % shards;

export const idf = (n, df) => Math.log(1 + (n - df + 0.5) / (df + 0.5));

function varint(out, n) {
  while (n >= 0x80) { out.push((n & 0x7f) | 0x80); n = Math.floor(n / 128); }
  out.push(n);
}

/** The index of `texts` (one per doc, in doc-index order): {bin, meta, lengths, postings}. */
export function build(texts, { shards = 1024, k1 = 1.5, b = 0.75 } = {}) {
  const lengths = new Uint32Array(texts.length);
  const postings = new Map(); // term -> {docs, tfs}
  texts.forEach((text, d) => {
    const ts = terms(text);
    lengths[d] = ts.length;
    const tf = new Map();
    for (const t of ts) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, n] of tf) {
      if (!postings.has(t)) postings.set(t, { docs: [], tfs: [] });
      const p = postings.get(t);
      p.docs.push(d);
      p.tfs.push(n);
    }
  });
  const byShard = Array.from({ length: shards }, () => []);
  for (const t of postings.keys()) byShard[shardOf(t, shards)].push(t);
  const bytes = [];
  const offsets = [0];
  const utf8 = new TextEncoder();
  for (const list of byShard) {
    for (const t of list.sort()) {
      const name = utf8.encode(t);
      varint(bytes, name.length);
      for (const x of name) bytes.push(x);
      const { docs, tfs } = postings.get(t);
      varint(bytes, docs.length);
      docs.forEach((d, i) => { varint(bytes, d - (i ? docs[i - 1] : 0)); varint(bytes, tfs[i]); });
    }
    offsets.push(bytes.length);
  }
  const total = lengths.reduce((a, x) => a + x, 0);
  const meta = { docs: texts.length, avgdl: total / Math.max(1, texts.length), k1, b, shards, offsets, terms: postings.size };
  return { bin: Uint8Array.from(bytes), meta, lengths, postings };
}

/** One shard's bytes: Map term -> {docs: Int32Array, tfs: Int32Array}. */
export function readShard(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const text = new TextDecoder();
  let at = 0;
  const next = () => {
    let n = 0;
    for (let mul = 1; ; mul *= 128) {
      const x = u[at++];
      n += (x & 0x7f) * mul;
      if (x < 0x80) return n;
    }
  };
  const out = new Map();
  while (at < u.length) {
    const len = next();
    const term = text.decode(u.subarray(at, at + len));
    at += len;
    const df = next();
    const docs = new Int32Array(df);
    const tfs = new Int32Array(df);
    for (let i = 0, d = 0; i < df; i++) { d += next(); docs[i] = d; tfs[i] = next(); }
    out.set(term, { docs, tfs });
  }
  return out;
}

/** Every doc's score for the query's postings (one {docs, tfs} per matched term), in query-term order. */
export function score(postings, lengths, { docs: n, avgdl, k1, b }) {
  const s = new Float64Array(n).fill(-Infinity);
  for (const { docs, tfs } of postings) {
    const w = idf(n, docs.length);
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i];
      const tf = tfs[i];
      const add = w * (tf / (tf + k1 * (1 - b + (b * lengths[d]) / avgdl)));
      s[d] = s[d] === -Infinity ? add : s[d] + add;
    }
  }
  return s;
}
