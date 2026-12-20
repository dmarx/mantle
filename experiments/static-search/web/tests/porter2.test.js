// experiments/static-search/web/tests/porter2.test.js
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stem } from "../src/core/porter2.js";

const { pairs } = JSON.parse(readFileSync(new URL("./porter2-vectors.json", import.meta.url)));

describe("porter2", () => {
  it("agrees with PyStemmer on 500 of the record's words", () => {
    const wrong = pairs.filter(([w, s]) => stem(w) !== s).map(([w, s]) => `${w}: ${stem(w)} not ${s}`);
    expect(wrong).toEqual([]);
  });
  it("leaves short words and exceptions alone", () => {
    expect(stem("is")).toBe("is");
    expect(stem("news")).toBe("news");
    expect(stem("skies")).toBe("sky");
  });
  it("conflates paste with past, where PyStemmer does not (the one known difference)", () => {
    expect(stem("paste")).toBe("past");
  });
});
