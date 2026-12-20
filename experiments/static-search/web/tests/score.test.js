// experiments/static-search/web/tests/score.test.js
import { describe, expect, it } from "vitest";
import { probe, queryVector, rows, scoreCluster, topDocs, weight } from "../src/core/score.js";

function rowBuffer(list, dims) {
  const buf = new ArrayBuffer(list.length * (4 + dims));
  const view = new DataView(buf);
  list.forEach(([scale, q], i) => {
    view.setFloat32(i * (4 + dims), scale, true);
    q.forEach((v, d) => view.setInt8(i * (4 + dims) + 4 + d, v));
  });
  return buf;
}

describe("score", () => {
  it("reads rows and averages them into a unit query", () => {
    const r = rows(rowBuffer([[0.5, [2, 0]], [1, [0, 1]]], 2), 2);
    expect(r.map((x) => [x.scale, [...x.q]])).toEqual([[0.5, [2, 0]], [1, [0, 1]]]);
    const q = queryVector(r, 2); // mean of [1, 0] and [0, 1]
    expect(q[0]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(q[1]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(queryVector([], 2)).toBeNull();
  });

  it("probes the best centroids first, ties to the lower cluster", () => {
    const c = rows(rowBuffer([[1, [0, 1]], [1, [1, 0]], [1, [1, 0]]], 2), 2);
    expect(probe(c, [1, 0], 2)).toEqual([1, 2]);
  });

  it("scores a cluster block and keeps each doc's best chunk", () => {
    const dims = 2;
    const buf = new ArrayBuffer(3 * dims + 3 * 4);
    new Int8Array(buf, 0, 6).set([10, 0, 0, 10, 5, 5]);
    const owners = new DataView(buf, 6);
    [7, 7, 3].forEach((d, i) => owners.setUint32(i * 4, d, true));
    const scored = scoreCluster(buf, 3, dims, weight([1, 0], [0.125, 0.125]));
    expect(scored.map(([d, s]) => [d, +s.toFixed(6)])).toEqual([[7, 1.25], [7, 0], [3, 0.625]]);
    expect(topDocs([...scored, [2, 0.625]], 2).map(([d]) => d)).toEqual([7, 2]);
  });
});
