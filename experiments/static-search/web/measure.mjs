// experiments/static-search/web/measure.mjs
// What a visitor pays for a search: a cold visit straight to a query,
// further queries in the same visit, and a warm revisit (disk cache kept).
// Same emulated network as duckdb-views/measure.mjs.
//
//   node measure.mjs [runs]   # serves the repository's site/ locally (npm run build there)
//   LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs [runs]
//
// Bytes are every response's transfer size, as Chromium reports it
// (encoded body plus headers), so local and live count the same way.
// Stage times (later queries) are the page's own: tokens fetched and
// every chunk scored; ranking and the shown titles.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../../../scripts/serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const RUNS = Number(process.argv[2] ?? 3);
const NETWORK = { offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const queries = JSON.parse(readFileSync(new URL("../queries.json", import.meta.url))).queries.map(([, q]) => q).slice(0, 11);
const LIVE = process.env.LIVE;
const server = LIVE ? null : serve(8133, new URL("../../../site", import.meta.url).pathname);
const base = LIVE ?? "http://localhost:8133/";
const hash = (q) => `#/search?${new URLSearchParams({ q })}`;

async function open(context, q) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", NETWORK);
  const sent = { bytes: 0 };
  cdp.on("Network.loadingFinished", (e) => { sent.bytes += e.encodedDataLength; });
  const t0 = Date.now();
  await page.goto(base + hash(q), { waitUntil: "commit" });
  await page.waitForFunction(() => window.__mantle?.route?.kind === "search"
    && document.querySelector("main").dataset.renderState === "rendered", null, { timeout: 120_000 });
  return { page, sent, ms: Date.now() - t0 };
}

const runs = [];
try {
  for (let i = 0; i < RUNS; i++) {
    const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "mantle-search-")));
    const cold = await open(context, queries[0]);
    await cold.page.waitForTimeout(300);
    const coldBytes = cold.sent.bytes;
    const next = [];
    for (const q of queries.slice(1)) {
      const before = cold.sent.bytes;
      const t = Date.now();
      await cold.page.evaluate((h) => { location.hash = h; }, hash(q));
      await cold.page.waitForFunction((q) => window.__mantle.route?.state?.q === q
        && document.querySelector("main").dataset.renderState === "rendered", q);
      const ms = Date.now() - t;
      await cold.page.waitForTimeout(200);
      next.push({ ms, bytes: cold.sent.bytes - before, page: await cold.page.evaluate(() => window.__mantle.last) });
    }
    await cold.page.close();
    const warm = await open(context, queries[0]);
    await warm.page.waitForTimeout(300);
    await context.close();
    runs.push({ coldMs: cold.ms, coldBytes, warmMs: warm.ms, warmBytes: warm.sent.bytes,
      nextMs: median(next.map((n) => n.ms)), nextBytes: median(next.map((n) => n.bytes)), next });
  }
} finally {
  server?.close();
}
const m = (k) => median(runs.map((r) => r[k]));
const summary = { coldMs: m("coldMs"), coldKB: +(m("coldBytes") / 1e3).toFixed(1),
  nextMs: m("nextMs"), nextStagesMs: Object.fromEntries(["score", "rankAndTitles"].map((k) =>
    [k, Math.round(median(runs.flatMap((r) => r.next.map((n) => n.page.stages[k]))))])), nextKB: +(m("nextBytes") / 1e3).toFixed(1), warmMs: m("warmMs"), warmKB: +(m("warmBytes") / 1e3).toFixed(1) };
console.log(JSON.stringify(summary));
mkdirSync("results", { recursive: true });
// measure-{local,live}-nprobe-*.json and *-ivf512-*: the standalone page this site replaced.
const name = `results/measure-site-${LIVE ? "live" : "local"}.json`;
writeFileSync(name, JSON.stringify({ when: new Date().toISOString(), network: NETWORK, runs: RUNS, base, summary, runs }, null, 2) + "\n");
