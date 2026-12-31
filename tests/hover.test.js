// tests/hover.test.js
import { describe, expect, it } from "vitest";
import { hoverQuery, hoverTexts } from "../src/core/hover.js";

describe("hover", () => {
  it("reads each code once, quoted", () => {
    expect(hoverQuery(["ADR-001", "ADR-001", "O'X-1"])).toEqual({
      files: ["hovers.parquet"],
      sql: "SELECT code, text FROM 'hovers.parquet' WHERE code IN ('ADR-001', 'O''X-1')",
    });
  });

  it("asks for a code once, however often it is wanted, and says when it has no text", async () => {
    const asked = [];
    const texts = hoverTexts(async ({ sql }) => { asked.push(sql.split("IN ")[1]); return [{ code: "ADR-001", text: "First" }]; });
    await Promise.all([texts.load(["ADR-001", "ADR-002"]), texts.of("ADR-001")]);
    expect([await texts.of("ADR-001"), await texts.of("ADR-002")]).toEqual(["First", null]);
    expect(asked).toEqual(["('ADR-001', 'ADR-002')"]);
    await texts.load(["ADR-002", "ADR-003"]);
    expect(asked[1]).toBe("('ADR-003')");
  });

  it("asks again after a read that failed", async () => {
    let fails = true;
    const texts = hoverTexts(async () => { if (fails) throw new Error("offline"); return [{ code: "ADR-001", text: "First" }]; });
    await expect(texts.load(["ADR-001"])).rejects.toThrow("offline");
    fails = false;
    expect(await texts.of("ADR-001")).toBe("First");
  });
});
