// tests/serve.test.js
// The local server answers with the content types GitHub Pages gives, so a page that works here works
// there: a browser never sniffs SVG, so an SVG served as octet-stream is not drawn at all.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serve } from "../scripts/serve.mjs";

describe("the local server's content types", () => {
  let server, base;
  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "serve-"));
    for (const f of ["a.svg", "a.png", "a.jpeg", "a.jpg", "a.css", "a.md"]) writeFileSync(join(dir, f), "x");
    server = serve(0, dir);
    await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
    base = `http://localhost:${server.address().port}/`;
  });
  afterAll(() => server.close());

  it("are Pages' for images, stylesheets and markdown", async () => {
    const type = async (f) => (await fetch(base + f)).headers.get("content-type");
    expect(await type("a.svg")).toBe("image/svg+xml");
    expect(await type("a.png")).toBe("image/png");
    expect(await type("a.jpeg")).toBe("image/jpeg");
    expect(await type("a.jpg")).toBe("image/jpeg");
    expect(await type("a.css")).toBe("text/css");
    expect(await type("a.md")).toBe("text/markdown");
  });
});
