// tests/rank.test.js
// The same cases as tests/test_rank.py: rank.js and rank.py agree by construction.
import { describe, expect, it } from "vitest";
import { boost, docScores, fuse, graph, like, order, satisfying, within } from "../src/core/rank.js";

const EDGES = new Uint32Array([0, 1, 1, 2, 3, 4, 1, 0, 2, 1, 4, 4]);
const nbrsOf = (g, d) => [...g.nbrs.slice(g.indptr[d], g.indptr[d + 1])];
const ids = (mask) => [...mask.keys()].filter((i) => mask[i]);

function block(vectors, owners, dims) { // one cluster block: int8 vectors then uint32 owners
  const buf = new ArrayBuffer(owners.length * (dims + 4));
  new Int8Array(buf, 0, vectors.length).set(vectors);
  const view = new DataView(buf, owners.length * dims);
  owners.forEach((o, i) => view.setUint32(i * 4, o, true));
  return { buf, n: owners.length };
}

describe("rank", () => {
  it("keeps what holds any value of every filter", () => {
    const status = [[0], [1], [], [0]];
    const tags = [[0, 1], [1], [1], [2]];
    expect(ids(satisfying([], 4))).toEqual([0, 1, 2, 3]);
    expect(ids(satisfying([{ held: tags, at: [0, 2] }], 4))).toEqual([0, 3]);
    expect(ids(satisfying([{ held: status, at: [0, 1] }, { held: tags, at: [1] }], 4))).toEqual([0, 1]);
  });

  it("builds an undirected graph without duplicates or self loops", () => {
    const g = graph(EDGES, 6);
    expect([0, 1, 2, 3, 4, 5].map((d) => nbrsOf(g, d))).toEqual([[1], [0, 2], [1], [4], [3], []]);
  });

  it("finds docs within hops, leaving out the start", () => {
    const g = graph(EDGES, 6);
    expect(ids(within(g, 0, 1))).toEqual([1]);
    expect(ids(within(g, 0, 2))).toEqual([1, 2]);
    expect(ids(within(g, 5, 2))).toEqual([]);
  });

  it("boosts by the best scored neighbour, and not at all for none", () => {
    const b = boost(Float64Array.from([0.5, 0.1, 0.3, 0.2, 0.4, 0.6]), graph(EDGES, 6), 0.5);
    [0.55, 0.35, 0.35, 0.4, 0.5, 0.6].forEach((v, i) => expect(b[i]).toBeCloseTo(v, 12));
    const c = boost(Float64Array.from([0.5, -Infinity, 0.3, 0.2, 0.4, 0.6]), graph(EDGES, 6), 0.5);
    expect([c[0], c[1], c[2]]).toEqual([0.5, -Infinity, 0.3]);
  });

  it("orders by score then index, dropping unscored, filtered and excluded docs", () => {
    const s = Float64Array.from([0.2, 0.5, -Infinity, 0.5, 0.1]);
    expect([...order(s)]).toEqual([1, 3, 0, 4]);
    expect([...order(s, Uint8Array.from([1, 0, 1, 1, 1]), 4)]).toEqual([3, 0]);
  });

  it("fuses rankings by the sum of their inverse ranks", () => {
    const N = -Infinity;
    const a = Float64Array.from([0.9, 0.8, 0.1, N]); // ranks 0, 1, 2
    const b = Float64Array.from([N, 7, 9, N]); // ranks 2, 1
    const f = fuse([a, b]);
    expect(f[0]).toBeCloseTo(1 / 61, 12);
    expect(f[1]).toBeCloseTo(1 / 62 + 1 / 62, 12);
    expect(f[2]).toBeCloseTo(1 / 63 + 1 / 61, 12);
    expect(f[3]).toBe(N); // in neither ranking: not a result
    expect([...order(f)]).toEqual([2, 1, 0]); // found by both outranks the first of one
    expect([...fuse([a.map((x) => x * 1000), b])]).toEqual([...f]); // the scales don't matter, only the ranks
    expect([...order(fuse([a]))]).toEqual([...order(a)]); // one ranking alone keeps its order
  });

  it("scores each doc as its best chunk across blocks", () => {
    const blocks = [block([10, 0, 0, 10], [0, 1], 2), block([5, 5], [0], 2)];
    const s = docScores(blocks, 2, Float64Array.from([0.1, 0]), 3);
    expect(s[0]).toBeCloseTo(1, 12);
    expect(s[1]).toBe(0);
    expect(s[2]).toBe(-Infinity);
  });

  it("makes a doc's query from the normalized mean of its stored chunks", () => {
    const blocks = [block([2, 0, 0, 1], [7, 3], 2), block([0, 2], [7], 2)];
    const v = like(blocks, 2, [0.5, 0.5], 7); // chunks (1, 0) and (0, 1)
    expect(v[0]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(v[1]).toBeCloseTo(Math.SQRT1_2, 6);
    expect(like(blocks, 2, [0.5, 0.5], 9)).toBeNull();
  });
});
