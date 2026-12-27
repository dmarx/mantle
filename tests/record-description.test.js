// tests/record-description.test.js
// The record description against luria's own rendering of its template (record.md.j2), over the facts
// `luria export` carries: luria's record, an empty one, and the cases each section's markup turns on.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recordDescription } from "../src/core/record-description.js";

const vectors = JSON.parse(readFileSync(new URL("./record-description-vectors.json", import.meta.url), "utf8"));

describe("recordDescription", () => {
  for (const v of vectors) {
    it(`matches luria's page for ${v.name}`, () => {
      expect(recordDescription(v.facts)).toBe(v.text);
    });
  }
});
