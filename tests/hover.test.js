// tests/hover.test.js
import { describe, expect, it } from "vitest";
import { applyHovers, hoverQuery } from "../src/core/hover.js";

describe("hover", () => {
  it("reads each code once, quoted", () => {
    expect(hoverQuery(["ADR-001", "ADR-001", "O'X-1"])).toEqual({
      files: ["hovers.parquet"],
      sql: "SELECT code, text FROM 'hovers.parquet' WHERE code IN ('ADR-001', 'O''X-1')",
    });
  });
  it("titles the links whose code has text, and leaves the others alone", () => {
    const a = { dataset: { doc: "ADR-001" } };
    const b = { dataset: { doc: "ADR-002" } };
    applyHovers([a, b], [{ code: "ADR-001", text: "First" }]);
    expect(a.title).toBe("First");
    expect(b.title).toBeUndefined();
  });
});
