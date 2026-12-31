// tests/mcp-parity.test.js
// The record server gives the site's answers. On a built site (MANTLE_TEST_SITE, else this
// repository's site/ when scripts/build-site.sh has built it), every search is run twice: by the
// site's code as the page runs it (src/search.js over HTTP, from scripts/serve.mjs, which answers
// as Pages does), and by the record server's `search` tool, from the build directory and from the
// site's URL through the disk cache, cold and then offline. Codes, titles, scores and totals must be
// equal, every engine. Without a built site the suite is skipped, and says so: CI's `site` job
// builds one and runs it.
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "../src/search.js";
import { BOOST } from "../src/core/search-route.js";
import { openRecord } from "../src/mcp/record.js";
import { openSource } from "../src/mcp/source.js";
import { serve } from "../scripts/serve.mjs";

const SITE = resolve(process.env.MANTLE_TEST_SITE ?? new URL("../site", import.meta.url).pathname);
const BUILT = existsSync(join(SITE, "data/manifest.json")) && existsSync(join(SITE, "search/manifest.json"));
// CI's `site` job sets MANTLE_TEST_SITE to the site it built: there a skip would be a pass that checked nothing.
if (!BUILT && process.env.MANTLE_TEST_SITE) throw new Error(`mcp-parity: MANTLE_TEST_SITE=${SITE} is not a built site with a search index`);
if (!BUILT) console.warn(`mcp-parity: skipped, no built site at ${SITE} (scripts/build-site.sh, or set MANTLE_TEST_SITE)`);

describe.skipIf(!BUILT)("the record server's search is the site's", () => {
  let server, base, page, fromDir, fromURL, offline, cases;
  beforeAll(async () => {
    server = serve(0, SITE);
    await new Promise((r) => (server.listening ? r() : server.once("listening", r)));
    base = `http://localhost:${server.address().port}/`;
    page = await connect(`${base}search/`); // the page's search, with the page's fetch
    fromDir = openRecord(openSource(SITE));
    const cache = mkdtempSync(join(tmpdir(), "mantle-parity-"));
    fromURL = openRecord(openSource(base, { cache }));
    // Offline: the same cache, and a network that answers only the manifests (which say which build is current).
    const manifests = (url, init) => (/manifest\.json$/.test(url) ? fetch(url, init) : Promise.reject(new Error(`offline: ${url}`)));
    offline = openRecord(openSource(base, { cache, fetch: manifests }));

    // Queries and options drawn from the build itself, so the suite runs on any record's site.
    const { codes, schemes, scheme } = JSON.parse(readFileSync(join(SITE, "search/codes.json"), "utf8"));
    const words = ["record", "decision", "search", "page", "link", "build"];
    const seed = (await page.search({ engine: "bm25", q: words.join(" ") })).results[0]?.[0] ?? codes[0];
    const others = schemes.filter((_, k) => scheme.includes(k)).slice(0, 2);
    const busiest = schemes[[...schemes.keys()].sort((a, b) => scheme.filter((x) => x === b).length - scheme.filter((x) => x === a).length)[0]];
    cases = [];
    for (const engine of ["blink8m", "bm25", "hybrid"]) {
      for (const q of ["how a decision is recorded", "search by keyword", words.join(" ")]) {
        cases.push({ engine, query: q }, { engine, query: q, scheme: busiest }, { engine, query: q, page: 2 },
          { engine, query: q, near: seed, hops: 1 }, { engine, query: q, near: seed, hops: 2, scheme: busiest });
        if (engine === "blink8m") cases.push({ engine, query: q, boost: true }, { engine, query: q, boost: true, near: seed });
      }
    }
    cases.push({ engine: "bm25", query: words.join(" "), filters: { scheme: others } });
    cases.push({ like: seed }, { like: seed, near: seed }, { like: seed, scheme: busiest, page: 2 });
  });
  afterAll(() => server?.close());

  // The tool's arguments as the page's search options (core/search-route.js's searchOptions).
  const asPage = (c) => ({ engine: c.engine ?? "blink8m", q: c.query ?? null, like: c.like ?? null, filters: { ...c.filters, ...(c.scheme ? { scheme: [c.scheme] } : {}) },
    boost: c.boost ? BOOST : 0, near: c.near ?? null, hops: c.hops ?? 2, page: c.page ?? 1 });

  it("gives the page's results for every search, from a directory and through the cache", async () => {
    let observed = 0;
    for (const c of cases) {
      const want = await page.search(asPage(c));
      for (const [how, record] of [["directory", fromDir], ["url", fromURL], ["offline cache", offline]]) {
        const got = await record.search(c);
        const label = `${how}: ${JSON.stringify(c)}`;
        expect(got.total, label).toBe(want.total);
        expect(got.pages, label).toBe(want.pages);
        expect(got.results.map((r) => [r.code, r.title, r.score]), label).toEqual(want.results);
      }
      if (want.results.length) observed += 1;
    }
    // DP-009: a parity that compared empty pages would pass on a broken search.
    expect(observed).toBeGreaterThan(cases.length * 0.8);
  });

  it("is sensitive to every option it passes on", async () => {
    const codesOf = async (c) => (await fromDir.search(c)).results.map((r) => r.code).join();
    const scoresOf = async (c) => (await fromDir.search(c)).results.map((r) => r.score).join();
    const base = cases[0];
    expect(await codesOf({ ...base, scheme: cases[1].scheme })).not.toBe(await codesOf(base));
    expect(await codesOf({ ...base, page: 2 })).not.toBe(await codesOf(base));
    expect(await scoresOf({ ...base, boost: true })).not.toBe(await scoresOf(base));
    const byKeyword = await codesOf({ ...base, engine: "bm25" });
    expect(byKeyword).not.toBe(await codesOf(base));
    expect([await codesOf(base), byKeyword]).not.toContain(await codesOf({ ...base, engine: "hybrid" }));
  });

  it("refuses what the page refuses, in the page's words", async () => {
    for (const c of [{ engine: "bm25", query: "x", boost: true }, { engine: "hybrid", query: "x", boost: true }, { engine: "hybrid", like: cases.at(-1).like }, { engine: "bm25", like: cases.at(-1).like }, { query: "x", near: "NOPE-0" }]) {
      const why = await page.search(asPage(c)).then(() => null, (e) => e.message);
      expect(why, JSON.stringify(c)).toBeTruthy();
      await expect(fromDir.search(c)).rejects.toThrow(why);
    }
    // A filter named like one of the search's own options would be lost in the address, so it is refused.
    await expect(fromDir.search({ query: "x", filters: { page: ["2"] } })).rejects.toThrow("`page` is not a filter");
    await expect(fromDir.search({ query: "x", filters: { nope: ["2"] } })).rejects.toThrow("`nope` is not a filter of this site's search");
    await expect(fromDir.search({ query: "x", hops: 3 })).rejects.toThrow("hops `3` is neither 1 nor 2");
  });
});

describe.skipIf(!BUILT)("the record server's documents and links are the site's", () => {
  it("reads every link from both ends: an out link of one document is an in link of the other", async () => {
    const record = openRecord(openSource(SITE));
    const { codes } = JSON.parse(readFileSync(join(SITE, "search/codes.json"), "utf8"));
    const seen = new Map(codes.map((c) => [c, null]));
    let outs = 0;
    for (const code of codes.slice(0, 60)) {
      const { links } = await record.links({ code });
      for (const l of links.filter((x) => x.dir === "out" && seen.has(x.code))) {
        outs += 1;
        const back = (await record.links({ code: l.code, relation: l.relation, direction: "in" })).links;
        expect(back.map((x) => x.code), `${code} -${l.relation}-> ${l.code}`).toContain(code);
      }
    }
    expect(outs).toBeGreaterThan(0); // DP-009: observed
  });

  it("shows a document with its frontmatter and body, and says so when there is none", async () => {
    const record = openRecord(openSource(SITE));
    const { codes } = JSON.parse(readFileSync(join(SITE, "search/codes.json"), "utf8"));
    const doc = await record.show({ code: codes[0] });
    expect(doc.code).toBe(codes[0]);
    expect(typeof doc.frontmatter).toBe("object");
    expect(doc.body.length).toBeGreaterThan(0);
    expect(doc.asOf.source).toBe(SITE);
    await expect(record.show({ code: "NOPE-0" })).rejects.toThrow("no document has code `NOPE-0`");
  });
});
