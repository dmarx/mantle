// experiments/static-search/web/check.mjs
// Does the site give the reference's answers? Every search in
// out/expected.json (Blink8M: written by build_site.py from reference.py:
// queries, "similar to" documents, pages and options) and
// out/expected-bm25.json (BM25: written by build-bm25.mjs from the postings
// in memory) is run through the site's own
// search (duckdb-views, which bundles web/src/search.js); token ids, totals,
// result codes and titles must be equal, and scores within 1e-9.
//
//   node check.mjs                    # serves ../../duckdb-views/site locally (npm run build there)
//   LIVE=https://dmarx.github.io/mantle/duckdb-views/ node check.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { serve } from "../../duckdb-views/serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const files = process.argv.length > 2 ? process.argv.slice(2) : ["../out/expected.json", "../out/expected-bm25.json"];
const expected = files.flatMap((f) => JSON.parse(readFileSync(f)));
const server = process.env.LIVE ? null : serve(8132, new URL("../../duckdb-views/site", import.meta.url).pathname);
const url = `${process.env.LIVE ?? "http://localhost:8132/"}#/search`;
const browser = await chromium.launch();
let failures = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(url);
  await page.waitForFunction(() => Boolean(window.__mantle));
  for (const want of expected) {
    const got = await page.evaluate(async (options) => {
      const { ids, total, results } = await window.__mantle.search(options);
      return { ids, total, results };
    }, want.options);
    const problems = [];
    if (JSON.stringify(got.ids) !== JSON.stringify(want.ids)) problems.push("token ids or terms");
    if (got.total !== want.total) problems.push(`total ${got.total} not ${want.total}`);
    if (JSON.stringify(got.results.map((r) => r[0])) !== JSON.stringify(want.results.map((r) => r[0]))) problems.push("result codes");
    else if (got.results.some((r, i) => Math.abs(r[2] - want.results[i][2]) > 1e-9 || r[1] !== want.results[i][1])) problems.push("titles or scores");
    if (problems.length) {
      failures += 1;
      console.log(`MISMATCH (${problems.join(", ")}): ${JSON.stringify(want.options)}\n  want ${JSON.stringify(want.results.map((r) => r[0]))}\n  got  ${JSON.stringify(got.results.map((r) => r[0]))}`);
    }
  }
  console.log(`${expected.length - failures}/${expected.length} searches agree with the reference`);
} finally {
  await browser.close();
  server?.close();
}
process.exit(failures ? 1 : 0);
