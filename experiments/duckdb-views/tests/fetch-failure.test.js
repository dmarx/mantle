// experiments/duckdb-views/tests/fetch-failure.test.js
import { describe, expect, it } from "vitest";
import { explain } from "../src/core/fetch-failure.js";

const URL0 = "https://example.org/site/data/";
const row = (file, status) => ({ file, url: URL0 + file, status });

describe("explain a failed query", () => {
  it("names each file the server would not serve, and its status", () => {
    const e = explain(new Error('IO Error: No files found that match the pattern "documents.18.parquet"'),
      [row("documents.18.parquet", 404), row("links.18.parquet", 200)]);
    expect(e.message).toContain("documents.18.parquet (HTTP 404)");
    expect(e.message).not.toContain("links.18.parquet");
    expect(e.message).toContain(`from ${URL0}`);
  });
  it("counts several, and says when nothing answered", () => {
    const e = explain(new Error("x"), [row("a.parquet", 404), row("b.parquet", null)]);
    expect(e.message).toContain("2 data files");
    expect(e.message).toContain("b.parquet (no response)");
  });
  it("leaves DuckDB's error alone when every file was served", () => {
    const original = new Error("Binder Error: column x not found");
    expect(explain(original, [row("a.parquet", 200), row("b.parquet", 206)])).toBe(original);
  });
});
