// src/search.js
// Searching the index files over HTTP, by meaning (Blink8M: the
// blink-8M static model, the default), by keyword (BM25), or both (hybrid:
// the two rankings fused by rank, core/rank.js's fuse).
// - vocab.json and centroids.bin once per visit;
// - one 260-byte Range request per distinct query token (its table row);
// - the probed clusters: probing every cluster (the default build has one)
//   fetches clusters.bin whole, once per visit, and `preload` starts that
//   before the first query, reporting progress; otherwise one Range
//   request per probed cluster;
// - the docs/<k>.json shards that hold the shown results' titles;
// - codes.json (codes and schemes, for options and "similar to") with the
//   index, and edges.bin (the record's links) the first time an option
//   needs the graph.
// - filters/<k>.json (each document's values of a field) the first time a
//   search is filtered by it.
// - BM25 (engine "bm25"): bm25.json and bm25-lengths.bin once per visit,
//   then one Range request per distinct query term, for the shard of
//   bm25.bin holding its postings (`?s=<shard>`). It never needs
//   clusters.bin, so a keyword search doesn't wait for that download.
// - hybrid: what each of the two fetches, and nothing more.
// A query's doc scores are kept (the last 20), so paging re-ranks without
// rescoring.
// Each range has a URL of its own (`?t=<id>`, `?c=<cluster>`): Chromium's
// HTTP cache lets one request per URL at a time write the cache entry, so
// ranges of one URL queue behind each other instead of running in
// parallel. The server ignores the query string, and a URL always asks
// for the same range, so the cache still holds each one.
// Everything fetched is kept for the visit. A Range request answered with
// anything but 206 is an error, not a silent download of the whole file.
import { once } from "./core/once.js";
import { makeTokenizer } from "./core/wordpiece.js";
import { probe, queryVector, rows, weight } from "./core/score.js";
import { boost, docScores, fuse, graph, like, order, satisfying, within } from "./core/rank.js";
import { queryTerms, readShard, score as bm25Score, shardOf } from "./core/bm25.js";

export const ENGINES = { blink8m: "Blink8M", bm25: "BM25", hybrid: "Hybrid" };

// `fetch` is the page's own unless a caller outside a browser passes one
// (the record server, src/mcp/, reads a local build or a disk cache with it):
// the same search over other bytes, never a second search.
export async function connect(base, { fetch = (...args) => globalThis.fetch(...args) } = {}) {
  const fetched = { bytes: 0, requests: 0 };
  const get = async (path, range, onProgress) => {
    const res = await fetch(base + path, range ? { headers: { Range: `bytes=${range[0]}-${range[1]}` } } : {});
    if (range ? res.status !== 206 : !res.ok) throw new Error(`${path}${range ? ` bytes ${range}` : ""}: HTTP ${res.status}`);
    const buf = onProgress ? await read(res, onProgress) : await res.arrayBuffer();
    fetched.bytes += buf.byteLength;
    fetched.requests += 1;
    return buf;
  };
  // The body, reporting bytes received (decoded: a gzipped response counts
  // what it decodes to, so progress compares with the uncompressed size).
  const read = async (res, onProgress) => {
    const parts = [];
    let got = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onProgress(got);
    }
    const out = new Uint8Array(got);
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out.buffer;
  };
  const json = async (path) => JSON.parse(new TextDecoder().decode(await get(path)));

  const manifest = await json("manifest.json");
  const { dims, row, tokenizer: tk } = manifest;
  const tokenizer = once(async () => makeTokenizer({ vocab: await json("vocab.json"), unk: tk.unk, prefix: tk.prefix, maxChars: tk.maxChars }));
  const centroids = once(async () => rows(await get("centroids.bin"), dims));
  const cache = new Map(); // key -> promise
  const memo = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };
  const tokenRow = (id) => memo(`t${id}`, async () => rows(await get(`tokens.bin?t=${id}`, [id * row, id * row + row - 1]), dims)[0]);
  const indexBytes = manifest.chunks * (dims + 4);
  const listeners = new Set();
  const whole = once(() => get("clusters.bin", null, (got) => listeners.forEach((f) => f(got, indexBytes))));
  const cluster = (c, all) => memo(`c${c}`, async () => {
    const [offset, n] = manifest.clusters[c];
    if (!n) return null;
    const size = n * (dims + 4);
    return { buf: all ? (await whole()).slice(offset, offset + size) : await get(`clusters.bin?c=${c}`, [offset, offset + size - 1]), n };
  });
  // Every token's row at once, for embedding whole passages: a query's few are fetched one by one.
  const table = once(async () => rows(await get("tokens.bin"), dims));
  const docShard = (k) => memo(`d${k}`, () => json(`docs/${k}.json`));
  const codes = once(() => json("codes.json"));
  const lookup = once(async () => new Map((await codes()).codes.map((c, i) => [c, i])));
  const offered = manifest.filters ?? [];
  // A filter's held values and the positions of those picked; one the site doesn't offer is refused by name.
  // A document's kind can always be asked for, offered or not: codes.json says it.
  const pick = async (field, values) => {
    if (field === "scheme") {
      const c = await codes();
      const at = values.map((v) => c.schemes.indexOf(v));
      if (at.includes(-1)) throw new Error(`no scheme \`${values[at.indexOf(-1)]}\`; the record's are ${c.schemes.join(", ")}`);
      return { held: c.scheme.map((k) => [k]), at };
    }
    const k = offered.findIndex((f) => f.field === field);
    if (k < 0) throw new Error(`\`${field}\` is not a filter of this site's search${offered.length ? `; its filters are ${offered.map((f) => f.field).join(", ")}` : ", which has none"}`);
    const at = values.map((v) => offered[k].values.findIndex((x) => x.value === v));
    const stray = values[at.indexOf(-1)];
    if (stray !== undefined) throw new Error(`no document has ${field} \`${stray}\`; there are ${offered[k].values.map((x) => x.value).join(", ")}`);
    return { held: await memo(`f${k}`, () => json(`filters/${k}.json`)), at };
  };
  const links = once(async () => graph(new Uint32Array(await get("edges.bin")), manifest.docs));
  const docOf = async (code) => {
    const d = (await lookup()).get(code);
    if (d === undefined) throw new Error(`no document has code \`${code}\``);
    return d;
  };
  const bm25 = once(() => json("bm25.json"));
  const bm25Lengths = once(async () => new Uint32Array(await get("bm25-lengths.bin")));
  const bm25Shard = (k) => memo(`b${k}`, async () => {
    const { offsets } = await bm25();
    return offsets[k + 1] > offsets[k] ? readShard(await get(`bm25.bin?s=${k}`, [offsets[k], offsets[k + 1] - 1])) : new Map();
  });
  async function keywordScores(q) {
    const ids = queryTerms(q);
    if (!ids.length) return { ids, held: [], scores: null, exclude: null };
    const meta = await bm25();
    const [lengths, found] = await Promise.all([bm25Lengths(),
      Promise.all(ids.map(async (t) => (await bm25Shard(shardOf(t, meta.shards))).get(t)))]);
    return { ids, held: ids.filter((_, i) => found[i]), scores: bm25Score(found.filter(Boolean), lengths, meta), exclude: null };
  }
  // Both rankings of the whole record, fused before any filter, so a filter never changes the order of what it keeps.
  // `ids` is what either engine could read of the query: Blink8M's token ids, and the terms some document holds.
  async function hybridScores(q, nprobe) {
    const [meaning, keyword] = await Promise.all([scoresFor("blink8m", q, null, nprobe), scoresFor("bm25", q, null, nprobe)]);
    const found = [meaning.scores, keyword.scores].filter(Boolean);
    return { ids: [...meaning.ids, ...keyword.held], scores: found.length ? fuse(found) : null, exclude: null };
  }
  const exhaustive = (nprobe) => nprobe >= manifest.clusters.length;
  const blocks = async (clusters, nprobe) => (await Promise.all(clusters.map((c) => cluster(c, exhaustive(nprobe))))).filter(Boolean);

  const scored = new Map(); // key -> promise of {ids, scores, exclude}; the last 20 kept
  function scoresFor(engine, q, likeCode, nprobe) {
    const key = JSON.stringify([engine, q, likeCode, nprobe]);
    if (!scored.has(key)) {
      scored.set(key, engine === "bm25" ? keywordScores(q) : engine === "hybrid" ? hybridScores(q, nprobe) : (async () => {
        let ids = [];
        let v;
        let exclude = null;
        if (likeCode != null) {
          exclude = await docOf(likeCode);
          const all = manifest.clusters.map((_, c) => c);
          v = like(await blocks(all, all.length), dims, manifest.scale, exclude);
        } else {
          ids = (await tokenizer())(q ?? "").filter((i) => i !== tk.unkId);
          v = queryVector(await Promise.all(ids.map(tokenRow)), dims); // repeats count, as in the mean
        }
        if (!v) return { ids, scores: null, exclude };
        const probed = probe(await centroids(), v, nprobe);
        return { ids, scores: docScores(await blocks(probed, nprobe), dims, weight(v, manifest.scale), manifest.docs), exclude };
      })());
      if (scored.size > 20) scored.delete(scored.keys().next().value);
    }
    return scored.get(key);
  }

  /**
   * One page of every document ranked for a query (`q`) or for a document's
   * own vectors (`like`: a code), optionally only those the `filters` keep ({field: [value, …]}: any of
   * the values of each), only docs
   * within `hops` links of `near` (a code), and lifted by linked
   * neighbours' scores (`boost`: alpha). rank.js has the arithmetic.
   * `engine` is "blink8m" (by meaning), "bm25" (by keyword) or "hybrid" (both); `like` and
   * `boost` are Blink8M's: "similar" is a vector, and the boost was
   * evaluated on its scores only. For BM25, `ids` are the query's terms.
   */
  async function search({ engine = "blink8m", q = null, like: likeCode = null, filters = {}, boost: alpha = 0, near = null,
    hops = 2, page = 1, size = 10, nprobe = manifest.nprobe } = {}) {
    if (!Object.hasOwn(ENGINES, engine)) throw new Error(`no search engine \`${engine}\`; there are ${Object.keys(ENGINES).join(", ")}`);
    if (engine !== "blink8m" && likeCode != null) throw new Error(`"similar to" compares documents' vectors, so it is Blink8M's, not ${ENGINES[engine]}'s`);
    if (engine !== "blink8m" && alpha) throw new Error(`lifting by links was evaluated on Blink8M's scores only, so ${ENGINES[engine]} doesn't offer it`);
    const t0 = performance.now();
    const before = { ...fetched };
    const { ids, scores, exclude } = await scoresFor(engine, q, likeCode, nprobe);
    const stages = { score: performance.now() - t0 };
    let total = 0;
    let results = [];
    if (scores) {
      const s = alpha ? boost(scores, await links(), alpha) : scores;
      let keep = null;
      const asked = Object.entries(filters).filter(([, values]) => values.length);
      if (asked.length) keep = satisfying(await Promise.all(asked.map(([field, values]) => pick(field, values))), manifest.docs);
      if (near) {
        const m = within(await links(), await docOf(near), hops);
        keep = keep ? keep.map((x, i) => x & m[i]) : m;
      }
      const ranked = order(s, keep, exclude);
      total = ranked.length;
      const shown = [...ranked.slice((page - 1) * size, page * size)];
      results = await Promise.all(shown.map(async (d) => [...(await docShard(Math.floor(d / manifest.docShard)))[d % manifest.docShard], s[d]]));
    }
    const ms = performance.now() - t0;
    stages.rankAndTitles = ms - stages.score;
    return { ids, total, page, pages: Math.ceil(total / size), results, ms, stages,
      bytes: fetched.bytes - before.bytes, requests: fetched.requests - before.requests };
  }

  /** Texts as the index's model embeds them: unit vectors, null for a text with no known token. */
  async function embed(texts) {
    const [tokenize, all] = await Promise.all([tokenizer(), table()]);
    return texts.map((text) => queryVector(tokenize(text).filter((i) => i !== tk.unkId).map((i) => all[i]), dims));
  }

  /** A document's title, by code. */
  async function title(code) {
    const d = await docOf(code);
    return (await docShard(Math.floor(d / manifest.docShard)))[d % manifest.docShard][1];
  }

  /** Start every once-per-visit download now; onProgress(got, total) follows clusters.bin. */
  async function preload(onProgress) {
    if (onProgress) listeners.add(onProgress);
    await Promise.all([tokenizer(), centroids(), codes(), ...(exhaustive(manifest.nprobe) ? [whole()] : [])]);
  }
  return { manifest, search, embed, title, preload, fetched, indexBytes };
}
