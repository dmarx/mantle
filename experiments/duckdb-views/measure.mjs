// experiments/duckdb-views/measure.mjs
// What a visitor pays for nucleation's literature view, two ways: this
// spike, served locally the way GitHub Pages serves files, and the live
// Quartz page. Every visit runs on the same emulated network.
//
//   node measure.mjs [runs]     # needs `npm run build`, and make_data.py run for data/ and data10/
//   LIVE=https://dmarx.github.io/mantle/duckdb-views/ node measure.mjs [runs]   # the deployed copy
//   ONLY="1x; next: " node measure.mjs [runs]   # only the targets whose name contains it
//
// - Bytes are exact. For the spike, the local server counts what it sent,
//   and Playwright counts what came from anywhere else (nothing, now that
//   the Parquet extension is served from the site). For Quartz, Playwright
//   counts every response.
// - Times are wall clock from navigation to declared readiness, the median
//   of `runs` cold visits, each in a fresh profile. A warm visit then
//   reopens the page in the same profile, whose disk cache is kept.
// - Memory: the page's JS heap only. The engine runs in a worker whose
//   heap this does not see (DuckDB's own duckdb_memory() reports 0).
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "../../scripts/serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const RUNS = Number(process.argv[2] ?? 3);
const SKIP_QUARTZ = Boolean(process.env.SKIP_QUARTZ);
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
    pages: document.querySelector("nav.pages")?.textContent?.trim() ?? null,
  }));
  const ext = external.reduce((a, s) => a + s.bytes, 0);
  const local = tally ? tally.bytes - before : 0;
  const sent = () => (tally ? tally.bytes : 0) + external.reduce((a, s) => a + s.bytes, 0);
  return { page, sent, ms, heap, ...info, bytes: local + ext, localBytes: local, externalBytes: ext,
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

async function target({ name, url, ready, tally, next }) {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "mantle-measure-")));
    const cold = await open(context, url, ready, tally);
    // The next page in the same visit: the engine is up, the footers of
    // files already read are cached, so this is what a page itself costs.
    let nextMs = null;
    let nextBytes = null;
    if (next) {
      const before = cold.sent();
      const t = Date.now();
      await cold.page.evaluate((h) => { location.hash = h; }, next);
      await cold.page.waitForFunction((h) => location.hash === h
        && ["rendered", "error"].includes(document.querySelector("main").dataset.renderState), next);
      nextMs = Date.now() - t;
      await cold.page.waitForTimeout(300);
      nextBytes = cold.sent() - before;
    }
    await cold.page.close();
    const warm = await open(context, url, ready, tally);
    await context.close();
    runs.push({ coldMs: cold.ms, warmMs: warm.ms, nextMs, nextBytes, coldBytes: cold.bytes, coldExternalBytes: cold.externalBytes,
      warmBytes: warm.bytes, heap: cold.heap, dom: cold.dom, pages: cold.pages, largest: cold.largest });
  }
  const m = (k) => median(runs.map((r) => r[k]));
  const summary = {
    coldMs: m("coldMs"), warmMs: m("warmMs"), nextMs: m("nextMs"), nextKB: next ? +(m("nextBytes") / 1e3).toFixed(1) : null,
    coldMB: +(m("coldBytes") / 1e6).toFixed(2), externalMB: +(m("coldExternalBytes") / 1e6).toFixed(2),
    warmMB: +(m("warmBytes") / 1e6).toFixed(2), heapMB: +(m("heap") / 1e6).toFixed(1),
    domNodes: m("dom"), pages: runs[0].pages,
  };
  console.log(`${name}\n  ${JSON.stringify(summary)}\n  largest external: ${runs[0].largest.join(", ")}`);
  return { name, url, summary, runs };
}

const results = [];
// Every page is a query over sharded Parquet. Round 1 (one file per
// table) is in results/measure-local.json and measure-live.json, commit
// b3396a4; round 2 (precomputed pages) in measure-precomputed-*.json;
// round 3 (sharded) in measure-sharded-*.json; round 4 (a view per scheme,
// from views.yaml) in measure-views-*.json; round 5 (graph views, a query
// compiled from luria.yaml run on demand, ADR-010) in measure-graph-*.json.
const ONLY = process.env.ONLY;
const TARGETS_ALL = [
  { name: "browse, 1x; next: leads, high urgency, by priority", hash: "#/list", next: "#/list/LEAD?sort=priority&urgency=high" },
  { name: "list, 1x, number order; next: a document", hash: "#/literature", next: "#/doc/THEORY-070" },
  { name: "list, 10x, title order; next: descending page 400", hash: "?data=data10#/literature?sort=title", next: "#/literature?sort=title&dir=desc&page=400" },
  { name: "document, 1x; next: another document", hash: "#/doc/ADR-065", next: "#/doc/CLAIM-1200" },
  { name: "document, 10x; next: another document", hash: "?data=data10#/doc/ADR-065~9", next: "#/doc/THEORY-070~3" },
  { name: "lines of argument, 1x; next: lines of work", hash: "#/graph/argument", next: "#/graph/lineage" },
  { name: "arguments by conclusion, 1x; next: a document", hash: "#/graph/argued_for", next: "#/doc/CLAIM-1200" },
];
const TARGETS = ONLY ? TARGETS_ALL.filter((t) => t.name.includes(ONLY)) : TARGETS_ALL;
const LIVE = process.env.LIVE;
if (LIVE) {
  for (const t of TARGETS) results.push(await target({ ...t, name: `${t.name}, on Pages`, url: `${LIVE}${t.hash}`, ready: spikeReady }));
} else {
  const tally = { bytes: 0, responses: 0 };
  const server = serve(8131, new URL("../../site", import.meta.url).pathname, { gzipWasm: true, tally });
  try {
    for (const t of TARGETS) results.push(await target({ ...t, url: `http://localhost:8131/${t.hash}`, ready: spikeReady, tally }));
  } finally {
    server.close();
  }
}
if (!SKIP_QUARTZ) results.push(await target({ name: "live Quartz page", url: "https://dmarx.github.io/nucleation/docs/literature/readme", ready: quartzReady }));

mkdirSync("results", { recursive: true });
writeFileSync("results/measure.json", JSON.stringify({ when: new Date().toISOString(), network: NETWORK, runs: RUNS, results }, null, 2));
