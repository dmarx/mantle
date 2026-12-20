// experiments/static-search/web/src/search.js
// Searching the index files over HTTP.
// - vocab.json and centroids.bin once per visit;
// - one 260-byte Range request per distinct query token (its table row);
// - the probed clusters: probing every cluster (the default build has one)
//   fetches clusters.bin whole, once per visit, and `preload` starts that
//   before the first query, reporting progress; otherwise one Range
//   request per probed cluster;
// - the docs/<k>.json shards that hold the results' titles.
// Each range has a URL of its own (`?t=<id>`, `?c=<cluster>`): Chromium's
// HTTP cache lets one request per URL at a time write the cache entry, so
// ranges of one URL queue behind each other instead of running in
// parallel. The server ignores the query string, and a URL always asks
// for the same range, so the cache still holds each one.
// Everything fetched is kept for the visit. A Range request answered with
// anything but 206 is an error, not a silent download of the whole file.
import { makeTokenizer } from "./core/wordpiece.js";
import { probe, queryVector, rows, scoreCluster, topDocs, weight } from "./core/score.js";

export async function connect(base) {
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
  const once = (f) => { let p; return () => (p ??= f()); };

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
  const docShard = (k) => memo(`d${k}`, () => json(`docs/${k}.json`));

  async function search(text, { nprobe = manifest.nprobe, k = 10 } = {}) {
    const t0 = performance.now();
    const before = { ...fetched };
    const ids = (await tokenizer())(text).filter((i) => i !== tk.unkId);
    const tokenRows = await Promise.all(ids.map(tokenRow)); // repeats count, as in the mean
    const stages = { tokens: performance.now() - t0 };
    const q = queryVector(tokenRows, dims);
    let results = [];
    let clusters = [];
    if (q) {
      clusters = probe(await centroids(), q, nprobe);
      const w = weight(q, manifest.scale);
      const all = nprobe >= manifest.clusters.length;
      const blocks = await Promise.all(clusters.map((c) => cluster(c, all)));
      stages.clusters = performance.now() - t0 - stages.tokens;
      const top = topDocs(blocks.filter(Boolean).flatMap(({ buf, n }) => scoreCluster(buf, n, dims, w)), k);
      results = await Promise.all(top.map(async ([d, s]) => [...(await docShard(Math.floor(d / manifest.docShard)))[d % manifest.docShard], s]));
    }
    const ms = performance.now() - t0;
    if (q) stages.scoreAndTitles = ms - stages.tokens - stages.clusters;
    return { ids, clusters, results, ms, stages,
      bytes: fetched.bytes - before.bytes, requests: fetched.requests - before.requests };
  }
  /** Start every once-per-visit download now; onProgress(got, total) follows clusters.bin. */
  async function preload(onProgress) {
    if (onProgress) listeners.add(onProgress);
    if (manifest.nprobe >= manifest.clusters.length) await Promise.all([tokenizer(), centroids(), whole()]);
    else await Promise.all([tokenizer(), centroids()]);
  }
  return { manifest, search, preload, fetched, indexBytes };
}
