// tests/configuration-reference.test.js
// The configuration reference against luria's own layout of the same facts (config_doc.layout): luria's
// page, and the cases its markup turns on, written to luria's docs/ and to another directory.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { configurationReference } from "../src/core/configuration-reference.js";

const vectors = JSON.parse(readFileSync(new URL("./configuration-reference-vectors.json", import.meta.url), "utf8"));

describe("configurationReference", () => {
  for (const v of vectors) {
    it(`matches luria's page for ${v.name}`, () => {
      expect(configurationReference(v.facts, v.output)).toBe(v.text);
    });
  }
});
