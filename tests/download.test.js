// tests/download.test.js
// How long a download has left, from the rate it is arriving at (src/talk/download.js).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { duration, eta, following } from "../src/talk/download.js";

describe("eta", () => {
  it("is what is left over the rate so far, once there is enough to go on", () => {
    const e = eta();
    e.saw(0, 0);
    e.saw(10, 1000);
    expect(e.left(100, 1000)).toBe(null);
    e.saw(20, 2000);
    e.saw(30, 3000);
    expect(e.left(100, 3000)).toBeCloseTo(7);
  });
  it("goes by the last seconds, not the whole download", () => {
    const e = eta();
    for (let s = 0; s <= 30; s++) e.saw(s * 100, s * 1000); // 100 a second
    for (let s = 31; s <= 60; s++) e.saw(3000 + (s - 30) * 10, s * 1000); // then 10
    expect(e.left(3400, 60_000)).toBeCloseTo(10);
  });
  it("doesn't count what was there when it began, as from the browser's cache", () => {
    const e = eta();
    for (let s = 0; s <= 5; s++) e.saw(900 + s, s * 1000);
    expect(e.left(1005, 5000)).toBeCloseTo(100);
  });
  it("grows while nothing arrives, then has no end", () => {
    const e = eta();
    for (let s = 0; s <= 5; s++) e.saw(s * 10, s * 1000);
    expect(e.left(100, 10_000)).toBeCloseTo(10);
    expect(e.left(100, 60_000)).toBe(Infinity);
  });
});

it("says a duration no more exactly than it is known", () => {
  expect([2, 21, 56, 61, 89, 91, 3500, 3600, 5000].map(duration)).toEqual(["5 seconds", "25 seconds", "1 minute", "1 minute",
    "1 minute", "2 minutes", "58 minutes", "1 hour", "1 hour 23 minutes"]);
});

describe("following", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("says how much has come and how long is left, and notices a stall without being told", () => {
    const said = [];
    const d = following((t) => said.push(t));
    for (let s = 0; s <= 7; s++) { d.progress({ loaded: s * 1e7, total: 14e8 }); vi.advanceTimersByTime(1000); }
    expect(said[0]).toBe("Loading the model: 0.00 of 1.40 GB");
    expect(said.at(-1)).toMatch(/^Loading the model: 0\.07 of 1\.40 GB, about [23] minutes left$/);
    vi.advanceTimersByTime(60_000);
    expect(said.at(-1)).toBe("Loading the model: 0.07 of 1.40 GB, but nothing is arriving just now");
    d.progress({ loaded: 14e8, total: 14e8 });
    expect(said.at(-1)).toBe("Starting the model…");
    const n = said.length;
    vi.advanceTimersByTime(5000);
    expect(said).toHaveLength(n);
  });
  it("changes the text at most once a second, and is silent once ended", () => {
    const said = [];
    const d = following((t) => said.push(t));
    for (let i = 0; i < 100; i++) { d.progress({ loaded: i * 1e6, total: 14e8 }); vi.advanceTimersByTime(30); }
    expect(said.length).toBeLessThanOrEqual(4);
    d.end();
    const n = said.length;
    vi.advanceTimersByTime(5000);
    expect(said).toHaveLength(n);
  });
});
