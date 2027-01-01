// tests/record-description.test.js
// The record description against the page luria's template (record.md.j2) rendered, less the two lines of
// configuration help its empty sections carried (luria#396), over the facts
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
    it(`links the configuration reference only from the header for ${v.name}`, () => {
      const page = recordDescription(v.facts);
      const header = page.slice(0, page.indexOf("\n## "));
      expect(page.split(`](${v.facts.schema})`).length - 1).toBe(1);
      expect(header).toContain(`](${v.facts.schema})`);
    });
  }
});
