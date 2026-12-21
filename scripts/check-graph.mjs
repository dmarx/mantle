// scripts/check-graph.mjs
// Each graph view, run as the page runs it, against the page luria wrote
// for the same view (ADR-010). The SQL runs in DuckDB-WASM — the build the
// page loads, here in Node — over the same graph.*.parquet files, and the
// layout is the page's own (src/core/graph-layout.js). Only the links
// differ: a committed page links a code to its file, relative to the
// page, and a blurb's bare codes are linked as `luria link --fix` links
// them. luria's GENERATED marker is luria's provenance and is skipped.
//
//   node scripts/check-graph.mjs --data site/data --record PATH/TO/record [--write OUT_DIR]
//   node scripts/check-graph.mjs --data site/data --url http://localhost:8000/
//
// With --url it checks the page instead: each view opened in Chromium must
// render the markdown this script renders from the same files, with the
// page's links (`#/doc/CODE`) — the page and Node share the SQL and the
// layout, so this checks the page ran them, over the files it was served.
//
// Exits 1 on any difference, after printing the first few lines of each.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { chainMarkdown, outlineMarkdown } from "../src/core/graph-layout.js";
import { plainRow } from "../src/core/plain.js";

const require = createRequire(import.meta.url);
const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs");
const dist = dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"));

export async function open(data) {
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: join(dist, "duckdb-mvp.wasm"), mainWorker: join(dist, "duckdb-node-mvp.worker.cjs") },
    eh: { mainModule: join(dist, "duckdb-eh.wasm"), mainWorker: join(dist, "duckdb-node-eh.worker.cjs") },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate(() => {});
  const con = db.connect();
  for (const name of ["nodes", "edges", "vals"]) {
    db.registerFileBuffer(`graph.${name}.parquet`, readFileSync(join(data, `graph.${name}.parquet`)));
    con.query(`CREATE TABLE ${name} AS SELECT * FROM 'graph.${name}.parquet'`);
  }
  return con;
}

const rowsOf = (con, sql) => con.query(sql).toArray().map((r) => r.toJSON());
export function run(con, view) {
  const t = performance.now();
  const rows = rowsOf(con, view.sql).map(plainRow);
  const counts = (view.counts ?? []).map((q) => Number(rowsOf(con, q)[0].n));
  return { rows, counts, ms: performance.now() - t };
}

function framed(con, output) {
  const paths = new Map(rowsOf(con, "SELECT code, path FROM nodes").map((r) => [r.code, r.path]));
  const link = (code) => (paths.has(code) ? relative(dirname(output), paths.get(code)) : code);
  const prose = (text) => text.replace(/(?<![\w[/-])([A-Z][A-Z0-9]*-\d+)(?![\w\]-])/g,
    (m, code) => (paths.has(code) ? `[${code}](${link(code)})` : m));
  return { link, prose };
}

function body(text) {
  const lines = text.split("\n");
  return (lines[0].startsWith("<!-- GENERATED") ? lines.slice(lines[1] === "" ? 2 : 1) : lines).join("\n");
}

async function main() {
  const { values } = parseArgs({ options: { data: { type: "string", default: "site/data" },
    record: { type: "string" }, write: { type: "string" }, url: { type: "string" } } });
  const manifest = JSON.parse(readFileSync(join(values.data, "manifest.json"), "utf8"));
  const con = await open(values.data);
  if (values.url) process.exit(await checkPage(con, manifest, values.url));
  let failed = 0;
  for (const view of manifest.graphs) {
    const { rows, counts, ms } = run(con, view);
    const opts = framed(con, view.output);
    const mine = view.kind === "chain" ? chainMarkdown(view, rows, opts) : outlineMarkdown(view, rows, counts, opts);
    if (values.write) {
      mkdirSync(values.write, { recursive: true });
      writeFileSync(join(values.write, `${view.name}.md`), mine);
    }
    const theirs = body(readFileSync(join(values.record, view.output), "utf8"));
    const a = mine.split("\n"), b = theirs.split("\n");
    // A line both sides spend on the same member of a cycle differs only in a depth neither defines.
    const cyclic = new Set(rows.filter((r) => r.cycle).map((r) => r.code));
    const codeOf = (line) => (line ?? "").match(/^\s*- \[([^\]]+)\]/)?.[1];
    const diff = [], cycle = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] === b[i]) continue;
      const same = codeOf(a[i]) && codeOf(a[i]) === codeOf(b[i]) && a[i].trim() === b[i].trim();
      (same && cyclic.has(codeOf(a[i])) ? cycle : diff).push(i);
    }
    const status = diff.length ? `DIFFERS at ${diff.length} of ${b.length} lines` : `identical (${b.length} lines)`;
    const note = cycle.length ? `; ${cycle.length} line(s) indent a cycle's members (${[...cyclic].join(", ")}) differently` : "";
    console.log(`${view.name} → ${view.output}: ${status}${note}, ${rows.length} rows in ${ms.toFixed(0)} ms`);
    for (const i of diff.slice(0, 4)) console.log(`  line ${i + 1}\n    mantle: ${a[i]}\n    luria:  ${b[i]}`);
    if (diff.length) failed++;
  }
  process.exit(failed ? 1 : 0);
}

async function checkPage(con, manifest, url) {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let failed = 0;
  for (const view of manifest.graphs) {
    const { rows, counts } = run(con, view);
    const link = (code) => `#/doc/${encodeURIComponent(code)}`;
    const want = view.kind === "chain" ? chainMarkdown(view, rows, { link }) : outlineMarkdown(view, rows, counts, { link });
    const t = performance.now();
    await page.goto(`${url}#/graph/${encodeURIComponent(view.name)}`);
    await page.waitForFunction(() => ["rendered", "error"].includes(document.querySelector("main").dataset.renderState)
      && window.__mantle.graph?.markdown !== undefined, null, { timeout: 120000 }).catch(() => {});
    const got = await page.evaluate(() => ({ state: document.querySelector("main").dataset.renderState,
      reason: document.querySelector("main").dataset.reason, ...window.__mantle.graph }));
    await page.evaluate(() => { delete window.__mantle.graph; });
    const ok = got.state === "rendered" && got.name === view.name && got.markdown === want;
    console.log(`${view.name}: ${ok ? "same markdown as Node" : `DIFFERS (${got.state}${got.reason ? `: ${got.reason}` : ""})`}` +
      `, ${got.rows} rows, query ${got.queryMs} ms, load ${got.loadMs} ms, ${(performance.now() - t).toFixed(0)} ms in all`);
    if (!ok) failed++;
  }
  await browser.close();
  return failed ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
