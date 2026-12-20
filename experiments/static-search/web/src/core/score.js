// experiments/static-search/web/src/core/score.js
// The arithmetic of a search, the same as ivf.py's: no fetching here.
// A row is a float32 scale then `dims` int8 values (layout.py). Values are
// dequantized to float32, as numpy does, then summed in float64.

/** Rows from a buffer of whole rows: [{scale, q}] in order. */
export function rows(buffer, dims) {
  const width = 4 + dims;
  const view = new DataView(buffer);
  const out = [];
  for (let at = 0; at + width <= buffer.byteLength; at += width) {
    out.push({ scale: view.getFloat32(at, true), q: new Int8Array(buffer, at + 4, dims) });
  }
  return out;
}

const dequantize = ({ scale, q }) => Float32Array.from(q, (v) => v * scale);

/** The query vector: the mean of its token rows, normalized, as float32. Null for no tokens. */
export function queryVector(tokenRows, dims) {
  if (!tokenRows.length) return null;
  const sum = new Float64Array(dims);
  for (const r of tokenRows) {
    const v = dequantize(r);
    for (let d = 0; d < dims; d++) sum[d] += v[d];
  }
  let norm = 0;
  for (let d = 0; d < dims; d++) { sum[d] /= tokenRows.length; norm += sum[d] * sum[d]; }
  norm = Math.sqrt(norm);
  return Float32Array.from(sum, (x) => x / norm);
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** The `nprobe` clusters whose centroids score best, best first; ties to the lower cluster. */
export function probe(centroidRows, query, nprobe) {
  const scored = centroidRows.map((r, k) => [dot(dequantize(r), query), k]);
  scored.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  return scored.slice(0, nprobe).map(([, k]) => k);
}

/** The query weighted by the corpus's per-dimension scale: a chunk scores int8 · weighted. */
export function weight(query, scale) {
  return Float64Array.from(query, (x, d) => x * Math.fround(scale[d]));
}
