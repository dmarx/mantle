// tests/graph-app.test.js
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { engineVersion, installGraphApp } from "../scripts/graph-app.mjs";

const EXT = Buffer.from("extension");
const PINS = { "v1.5.4": { wasm_eh: createHash("sha256").update(EXT).digest("hex") } };

function built(engine = "v1.2.0\0v1.5.4\0v1.5.3\0") {
  const dir = mkdtempSync(join(tmpdir(), "strata-g-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "app");
  writeFileSync(join(dir, "local-config.yaml"), "queries: {}");
  writeFileSync(join(dir, "assets/duckdb-eh-abc.wasm"), engine);
  return dir;
}
const site = () => mkdtempSync(join(tmpdir(), "site-"));

describe("installing the graph app", () => {
  it("reads the engine's version as the newest its binary names", () => {
    expect(engineVersion("v1.4.10\0v1.4.9\0xv9.9.9 v1.10.0-dev")).toBe("v1.4.10");
    expect(engineVersion("none")).toBeNull();
  });

  it("copies the app, set to open on this site's record", async () => {
    const [from, to] = [built(), site()];
    const real = globalThis.fetch;
    const asked = [];
    globalThis.fetch = async (url) => { asked.push(url); return new Response(EXT); };
    try { await installGraphApp(from, to, PINS); } finally { globalThis.fetch = real; }
    expect(readFileSync(join(to, "strata-g/index.html"), "utf8")).toBe("app");
    expect(readFileSync(join(to, "strata-g/local-config.yaml"), "utf8")).toMatch(/source: \.\.\/\n/);
    expect(existsSync(join(to, "strata-g/extensions/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm"))).toBe(true);
    expect(asked).toEqual(["https://extensions.duckdb.org/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm"]);
  });

  it("refuses a directory that is no build, an engine with no pins, and a file that is not the pinned one", async () => {
    await expect(installGraphApp(site(), site(), PINS)).rejects.toThrow(/not a built strata-g/);
    await expect(installGraphApp(built("v1.6.0"), site(), PINS)).rejects.toThrow(/DuckDB is v1\.6\.0.*pins extensions for v1\.5\.4/);
    const real = globalThis.fetch;
    globalThis.fetch = async () => new Response("other");
    try { await expect(installGraphApp(built(), site(), PINS)).rejects.toThrow(/not the pinned/); } finally { globalThis.fetch = real; }
  });
});
