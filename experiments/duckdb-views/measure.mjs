// experiments/duckdb-views/measure.mjs
// What a visitor pays for nucleation's literature view, two ways: this
// spike, served locally the way GitHub Pages serves files, and the live
// Quartz page. Every visit runs on the same emulated network.
//
//   node measure.mjs [runs]     # needs `npm run build` and make_data.py run for data/ and data10/
//   LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs [runs]   # the deployed copy
//
// - Bytes are exact. For the spike, the local server counts what it sent,
//   and Playwright counts what came from anywhere else (DuckDB loads its
//   Parquet extension from extensions.duckdb.org). For Quartz, Playwright
//   counts every response.
// - Times are wall clock from navigation to declared readiness, the median
//   of `runs` cold visits, each in a fresh profile. A warm visit then
//   reopens the page in the same profile, whose disk cache is kept.
// - Memory: the page's JS heap only. The spike's engine runs in a worker
//   whose heap this does not see, and DuckDB's own duckdb_memory() reports
//   0 for it, so the spike's memory is not measured here.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const RUNS = Number(process.argv[2] ?? 3);
const NETWORK = { offline: false, latency: 40, downloadThroughput: 20e6 / 8, uploadThroughput: 5e6 / 8 };
const median = (xs) => { const s = xs.filter((x) => x !== null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

async function open(context, url, ready, tally) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", NETWORK);
  await cdp.send("Performance.enable");
  const external = [];
  page.on("requestfinished", async (req) => {
    if (tally && req.url().startsWith("http://localhost")) return;
    try { const s = await req.sizes(); external.push({ url: req.url(), bytes: s.responseBodySize + s.responseHeadersSize }); } catch { /* closed */ }
  });
  const before = tally ? tally.bytes : 0;
  const t0 = Date.now();
  await page.goto(url, { waitUntil: "commit", timeout: 600_000 });
  await ready(page);
  const ms = Date.now() - t0;
  await page.waitForTimeout(500);
  const { metrics } = await cdp.send("Performance.getMetrics");
  const heap = metrics.find((m) => m.name === "JSHeapUsedSize").value;
  const info = await page.evaluate(() => ({
    dom: document.getElementsByTagName("*").length,
    pages: document.querySelector("#pages")?.textContent?.trim() ?? null,
  }));
  const ext = external.reduce((a, s) => a + s.bytes, 0);
  const local = tally ? tally.bytes - before : 0;
  return { page, ms, heap, ...info, bytes: local + ext, localBytes: local, externalBytes: ext,
    largest: [...external].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((s) => `${s.url.split("/").pop().slice(0, 40)} ${(s.bytes / 1e6).toFixed(2)} MB`) };
}

const spikeReady = (page) => page.waitForSelector('main[data-render-state="rendered"]', { timeout: 600_000 });
const quartzReady = async (page) => {
  // No declared readiness: the load event, then the content index every
  // Quartz page fetches, fetched and parsed.
  await page.waitForLoadState("load", { timeout: 600_000 });
  await page.waitForFunction(() => typeof fetchData !== "undefined", null, { timeout: 600_000 });
  await page.evaluate(() => fetchData.then(() => true));
};

async function target({ name, url, ready, tally, resort }) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "mantle-measure-")));
    const cold = await open(context, url, ready, tally);
    let resortMs = null;
    if (resort) {
      const t = Date.now();
      await cold.page.click('a[data-sort="title"]');
      await cold.page.waitForFunction(() => window.__mantle.state?.sort === "title"
        && document.querySelector("main").dataset.renderState === "rendered");
      resortMs = Date.now() - t;
    }
    await cold.page.close();
    const warm = await open(context, url, ready, tally);
    await context.close();
    runs.push({ coldMs: cold.ms, warmMs: warm.ms, resortMs, coldBytes: cold.bytes, coldExternalBytes: cold.externalBytes,
      warmBytes: warm.bytes, heap: cold.heap, dom: cold.dom, pages: cold.pages, largest: cold.largest });
  }
  const m = (k) => median(runs.map((r) => r[k]));
  const summary = {
    coldMs: m("coldMs"), warmMs: m("warmMs"), resortMs: m("resortMs"),
    coldMB: +(m("coldBytes") / 1e6).toFixed(2), externalMB: +(m("coldExternalBytes") / 1e6).toFixed(2),
    warmMB: +(m("warmBytes") / 1e6).toFixed(2), heapMB: +(m("heap") / 1e6).toFixed(1),
    domNodes: m("dom"), pages: runs[0].pages,
  };
  console.log(`${name}\n  ${JSON.stringify(summary)}\n  largest external: ${runs[0].largest.join(", ")}`);
  return { name, url, summary, runs };
}

const results = [];
const LIVE = process.env.LIVE;
if (LIVE) {
  results.push(await target({ name: "spike on Pages, 1x, number order", url: `${LIVE}#`, ready: spikeReady, resort: true }));
  results.push(await target({ name: "spike on Pages, 10x, title order", url: `${LIVE}?data=data10#?sort=title`, ready: spikeReady }));
  results.push(await target({ name: "spike on Pages, 10x, last page", url: `${LIVE}?data=data10#?page=871`, ready: spikeReady }));
}
for (const gzipWasm of LIVE ? [] : [true, false]) {
  const tally = { bytes: 0, responses: 0 };
  const port = gzipWasm ? 8131 : 8132;
  const server = serve(port, "site", { gzipWasm, tally });
  const base = `http://localhost:${port}/`;
  const wasm = gzipWasm ? "wasm gzipped" : "wasm uncompressed";
  try {
    results.push(await target({ name: `spike, 1x, number order (${wasm})`, url: `${base}#`, ready: spikeReady, tally, resort: true }));
    if (gzipWasm) {
      results.push(await target({ name: `spike, 10x, title order (${wasm})`, url: `${base}?data=data10#?sort=title`, ready: spikeReady, tally }));
      results.push(await target({ name: `spike, 10x, last page (${wasm})`, url: `${base}?data=data10#?page=871`, ready: spikeReady, tally }));
    }
  } finally {
    server.close();
  }
}
results.push(await target({ name: "live Quartz page", url: "https://dmarx.github.io/nucleation/docs/literature/readme", ready: quartzReady }));

mkdirSync("results", { recursive: true });
writeFileSync("results/measure.json", JSON.stringify({ when: new Date().toISOString(), network: NETWORK, runs: RUNS, results }, null, 2));
