// experiments/static-search/web/tests/score.test.js
import { describe, expect, it } from "vitest";
import { probe, queryVector, rows } from "../src/core/score.js";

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
});
