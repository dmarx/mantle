// src/core/rank.js
// Ranking every document for a query, with the options that use the
// record's graph: the same arithmetic as rank.py (which documents it).
// Links are undirected; a doc scores as its best chunk; unscored is -Infinity.

/** CSR adjacency from uint32 (source, target) pairs: {indptr, nbrs}, sorted and deduplicated. */
export function graph(edges, nDocs) {
  const sets = Array.from({ length: nDocs }, () => new Set());
  for (let i = 0; i < edges.length; i += 2) {
    const [a, b] = [edges[i], edges[i + 1]];
    if (a !== b) { sets[a].add(b); sets[b].add(a); }
  }
  const indptr = new Int32Array(nDocs + 1);
  sets.forEach((s, d) => { indptr[d + 1] = indptr[d] + s.size; });
  const nbrs = new Int32Array(indptr[nDocs]);
  sets.forEach((s, d) => nbrs.set([...s].sort((x, y) => x - y), indptr[d]));
  return { indptr, nbrs };
}

/** Each doc's best chunk score over cluster blocks ({buf, n}: n int8 vectors, then n uint32 owners). */
export function docScores(blocks, dims, weighted, nDocs) {
  const best = new Float64Array(nDocs).fill(-Infinity);
  for (const { buf, n } of blocks) {
    const vectors = new Int8Array(buf, 0, n * dims);
    const owners = new DataView(buf, n * dims, n * 4);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let d = 0, at = i * dims; d < dims; d++) s += vectors[at + d] * weighted[d];
      const doc = owners.getUint32(i * 4, true);
      if (s > best[doc]) best[doc] = s;
    }
  }
  return best;
}

/** s + alpha * (best scored neighbour's s); unchanged for a doc unscored or without scored neighbours. */
export function boost(scores, { indptr, nbrs }, alpha) {
  const out = Float64Array.from(scores);
  for (let d = 0; d < scores.length; d++) {
    if (scores[d] === -Infinity) continue;
    let best = -Infinity;
    for (let i = indptr[d]; i < indptr[d + 1]; i++) if (scores[nbrs[i]] > best) best = scores[nbrs[i]];
    if (best > -Infinity) out[d] = scores[d] + alpha * best;
  }
  return out;
}

/** Several rankings as one, by reciprocal rank fusion: a doc scores the sum of 1 / (k + its rank) over the rankings
 *  that hold it, so engines whose scores share no scale can be merged; unscored in all of them, it stays unscored.
 *  Only the page has this one: k = 60 is the value experiments/static-search measured. */
export function fuse(rankings, k = 60) {
  const out = new Float64Array(rankings[0].length).fill(-Infinity);
  for (const scores of rankings) {
    order(scores).forEach((d, i) => { out[d] = (out[d] === -Infinity ? 0 : out[d]) + 1 / (k + 1 + i); });
  }
  return out;
}

/** A mask of the docs at most `hops` links from `start`, not including it. */
export function within({ indptr, nbrs }, start, hops) {
  const seen = new Uint8Array(indptr.length - 1);
  seen[start] = 1;
  let frontier = [start];
  for (let h = 0; h < hops; h++) {
    const next = [];
    for (const d of frontier) {
      for (let i = indptr[d]; i < indptr[d + 1]; i++) if (!seen[nbrs[i]]) { seen[nbrs[i]] = 1; next.push(nbrs[i]); }
    }
    frontier = next;
  }
  seen[start] = 0;
  return seen;
}

/** A doc's stored chunks (dequantized to float32), averaged and normalized: a query for "similar to". */
export function like(blocks, dims, scale, doc) {
  const sum = new Float64Array(dims);
  let count = 0;
  for (const { buf, n } of blocks) {
    const vectors = new Int8Array(buf, 0, n * dims);
    const owners = new DataView(buf, n * dims, n * 4);
    for (let i = 0; i < n; i++) {
      if (owners.getUint32(i * 4, true) !== doc) continue;
      for (let d = 0; d < dims; d++) sum[d] += Math.fround(vectors[i * dims + d] * Math.fround(scale[d]));
      count += 1;
    }
  }
  if (!count) return null;
  let norm = 0;
  for (let d = 0; d < dims; d++) { sum[d] /= count; norm += sum[d] * sum[d]; }
  norm = Math.sqrt(norm);
  return Float32Array.from(sum, (x) => x / norm);
}

/** Which docs satisfy every filter picked, each by holding any of its values. `picked` is [{held, at}]: each doc's
 *  values by position (the index's filters/<k>.json), and the positions picked. */
export function satisfying(picked, docs) {
  const keep = new Uint8Array(docs).fill(1);
  for (const { held, at } of picked) {
    const wanted = new Set(at);
    for (let d = 0; d < docs; d++) if (!held[d].some((v) => wanted.has(v))) keep[d] = 0;
  }
  return keep;
}

/** Doc indices by score (ties to the lower index), without unscored, filtered-out (`keep`) or `exclude`d docs. */
export function order(scores, keep = null, exclude = null) {
  const docs = [];
  for (let d = 0; d < scores.length; d++) {
    if (scores[d] === -Infinity || (keep && !keep[d]) || d === exclude) continue;
    docs.push(d);
  }
  docs.sort((a, b) => scores[b] - scores[a] || a - b);
  return Int32Array.from(docs);
}
