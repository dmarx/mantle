// tests/mcp-source.test.js
// Where the record server reads a site from (src/mcp/source.js): a build directory, or a site's URL
// with its files kept on disk under the build's name.
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openSource, rangeOf, slugOf } from "../src/mcp/source.js";

const STAMP = { commit: "4cd2c7ce3c6655d326ca87a42777a76eeecb2299", committed: "2026-12-23T06:40:14+00:00", exported: "2026-12-23T18:05:00+00:00", luria: "2.3.0" };
const BYTES = Uint8Array.from({ length: 64 }, (_, i) => i);

function site(files) {
  const dir = mkdtempSync(join(tmpdir(), "mantle-site-"));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), typeof body === "string" ? body : body);
  }
  return dir;
}

// A site on a fake network: the files of a build, a log of what was asked, and Range answered as Pages does.
function network(files, { lastModified = "Wed, 23 Dec 2026 18:09:11 GMT" } = {}) {
  const asked = [];
  const fetch = async (url, init = {}) => {
    const range = init.headers?.Range;
    asked.push(`${url.replace("https://x.test/rec/", "")}${range ? ` ${range}` : ""}`);
    const body = files[new URL(url).pathname.replace("/rec/", "")];
    if (body === undefined) return new Response(null, { status: 404 });
    const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
    const headers = { "last-modified": lastModified };
    if (!range) return new Response(bytes, { status: 200, headers });
    const [, a, b] = /bytes=(\d+)-(\d+)/.exec(range).map(Number);
    return new Response(bytes.slice(a, b + 1), { status: 206, headers });
  };
  return { fetch, asked, files };
}

const bytesOf = async (res) => [...new Uint8Array(await res.arrayBuffer())];

describe("a build directory", () => {
  it("serves its files and their ranges, and says what it is as of", async () => {
    const dir = site({ "data/manifest.json": JSON.stringify({ build: STAMP, views: [] }), "search/manifest.json": "{}", "search/tokens.bin": BYTES });
    const snap = await openSource(dir).snapshot();
    expect(snap.asOf).toMatchObject({ source: dir, ...STAMP });
    expect(snap.asOf.note).toBeUndefined();
    const r = await snap.fetch("search/tokens.bin?t=2", { headers: { Range: "bytes=8-11" } });
    expect(r.status).toBe(206);
    expect(await bytesOf(r)).toEqual([8, 9, 10, 11]);
    expect((await snap.fetch("search/nothing.bin")).status).toBe(404);
    expect(await snap.file("search/tokens.bin")).toBe(join(dir, "search/tokens.bin"));
    await expect(snap.file("data/documents.9.parquet")).rejects.toThrow(/not in the build directory/);
  });

  it("refuses a directory that is not a built site, by name", () => {
    expect(() => openSource(mkdtempSync(join(tmpdir(), "empty-")))).toThrow(/is not a built site: it has no data\/manifest.json/);
    expect(() => openSource(undefined)).toThrow(/no source/);
  });
});

describe("a site's URL", () => {
  const files = () => ({ "data/manifest.json": JSON.stringify({ build: STAMP }), "search/manifest.json": "{}",
    "search/tokens.bin": BYTES, "search/codes.json": "{\"codes\":[]}", "data/documents.0.parquet": BYTES });

  it("fetches each range the page asks for once, and keeps it on disk across restarts", async () => {
    const cache = mkdtempSync(join(tmpdir(), "mantle-cache-"));
    const net = network(files());
    const snap = await openSource("https://x.test/rec", { cache, fetch: net.fetch }).snapshot();
    const range = { headers: { Range: "bytes=4-7" } };
    expect(await bytesOf(await snap.fetch("search/tokens.bin?t=1", range))).toEqual([4, 5, 6, 7]);
    expect(await bytesOf(await snap.fetch("search/tokens.bin?t=1", range))).toEqual([4, 5, 6, 7]);
    // The page's own request, query string and all, asked of the network once.
    expect(net.asked.filter((a) => a.startsWith("search/tokens"))).toEqual(["search/tokens.bin?t=1 bytes=4-7"]);
    // A restart (a new source over the same cache) asks again only for the manifests, which say which build is current.
    const again = network(files());
    const snap2 = await openSource("https://x.test/rec/", { cache, fetch: again.fetch }).snapshot();
    expect(snap2.id).toBe(snap.id);
    expect(await bytesOf(await snap2.fetch("search/tokens.bin?t=1", range))).toEqual([4, 5, 6, 7]);
    expect(again.asked).toEqual(["data/manifest.json", "search/manifest.json"]);
  });

  it("serves ranges from a whole file once it has one, and data files whole, for DuckDB", async () => {
    const net = network(files());
    const snap = await openSource("https://x.test/rec/", { cache: mkdtempSync(join(tmpdir(), "c-")), fetch: net.fetch }).snapshot();
    expect((await snap.fetch("search/tokens.bin")).status).toBe(200);
    expect(await bytesOf(await snap.fetch("search/tokens.bin?t=3", { headers: { Range: "bytes=12-13" } }))).toEqual([12, 13]);
    const local = await snap.file("data/documents.0.parquet");
    expect(local.startsWith(snap.cacheDir)).toBe(true);
    await snap.file("data/documents.0.parquet");
    expect(net.asked.filter((a) => !a.endsWith("manifest.json"))).toEqual(["search/tokens.bin", "data/documents.0.parquet"]);
  });

  it("passes a failure on with its status, and keeps nothing of it", async () => {
    const net = network(files());
    const snap = await openSource("https://x.test/rec/", { cache: mkdtempSync(join(tmpdir(), "c-")), fetch: net.fetch }).snapshot();
    expect((await snap.fetch("search/clusters.bin")).status).toBe(404); // search.js turns this into "clusters.bin: HTTP 404"
    expect((await snap.fetch("search/clusters.bin", { headers: { Range: "bytes=0-3" } })).status).toBe(404);
    await expect(snap.file("data/documents.7.parquet")).rejects.toThrow("https://x.test/rec/data/documents.7.parquet: HTTP 404");
    net.files["search/clusters.bin"] = BYTES;
    expect((await snap.fetch("search/clusters.bin")).status).toBe(200);
  });

  it("refuses a URL that is not a mantle site, by name", async () => {
    const net = network({});
    await expect(openSource("https://x.test/rec/", { cache: mkdtempSync(join(tmpdir(), "c-")), fetch: net.fetch }).snapshot())
      .rejects.toThrow("https://x.test/rec/data/manifest.json: HTTP 404; is https://x.test/rec/ a mantle site?");
  });

  it("names a new build afresh, and keeps the last two builds on disk", async () => {
    const cache = mkdtempSync(join(tmpdir(), "c-"));
    const net = network(files());
    const source = openSource("https://x.test/rec/", { cache, fetch: net.fetch });
    const ids = [];
    for (const n of [1, 2, 3]) {
      net.files["data/manifest.json"] = JSON.stringify({ build: { ...STAMP, exported: `2026-12-2${n}` } });
      ids.push((await source.snapshot()).id);
      await new Promise((r) => setTimeout(r, 15)); // the builds are told apart by when each was last opened
    }
    expect(new Set(ids).size).toBe(3);
    expect(readdirSync(join(cache, slugOf("https://x.test/rec/"))).sort()).toEqual(ids.slice(1).sort());
  });

  it("says when the build carries no stamp, and what it reads instead", async () => {
    const net = network({ ...files(), "data/manifest.json": "{}" });
    const snap = await openSource("https://x.test/rec/", { cache: mkdtempSync(join(tmpdir(), "c-")), fetch: net.fetch }).snapshot();
    expect(snap.asOf.served).toBe("2026-12-23T18:09:11.000Z");
    expect(snap.asOf.commit).toBeUndefined();
    expect(snap.asOf.note).toMatch(/carries no build stamp/);
  });
});

describe("Range headers", () => {
  it("reads the one form search.js sends, and refuses others", () => {
    expect(rangeOf({ headers: { Range: "bytes=3-9" } })).toEqual([3, 9]);
    expect(rangeOf({})).toBeNull();
    expect(rangeOf(undefined)).toBeNull();
    expect(() => rangeOf({ headers: { Range: "bytes=-9" } })).toThrow(/not one the record server reads/);
  });
});
