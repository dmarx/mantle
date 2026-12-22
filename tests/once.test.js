// tests/once.test.js
import { describe, expect, it } from "vitest";
import { once } from "../src/core/once.js";

describe("once", () => {
  it("runs a success once and hands every caller the same answer", async () => {
    let runs = 0;
    const get = once(async () => ++runs);
    expect(await Promise.all([get(), get()])).toEqual([1, 1]);
    expect(await get()).toBe(1);
    expect(runs).toBe(1);
  });

  it("shares one attempt between callers while it is pending", async () => {
    let runs = 0;
    const get = once(() => new Promise((resolve) => { runs++; setTimeout(() => resolve("x"), 5); }));
    await Promise.all([get(), get(), get()]);
    expect(runs).toBe(1);
  });

  it("forgets a failure, so the next call tries again rather than failing for the rest of the visit", async () => {
    let runs = 0;
    const get = once(async () => { if (++runs === 1) throw new Error("connection reset"); return "served"; });
    await expect(get()).rejects.toThrow("connection reset");
    expect(await get()).toBe("served");
    expect(runs).toBe(2);
  });
});
