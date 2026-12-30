// scripts/check-search.mjs
// Does the site give the reference's answers? Every search in the files
// named (for nucleation, experiments/static-search's expected.py writes the
// Blink8M answers with mantle/search/reference.py, and
// web/expected-bm25.mjs the BM25 ones from the postings in memory) is run
// through the site's own search (src/search.js); token ids, totals, result
// codes and titles must be equal, and scores within 1e-9.
//
//   node scripts/check-search.mjs EXPECTED.json ...      # serves site/ locally (npm run build first)
//   LIVE=https://dmarx.github.io/mantle/ node scripts/check-search.mjs EXPECTED.json ...
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const files = process.argv.slice(2);
if (!files.length) throw new Error("name the expected-answer files to check");
const expected = files.flatMap((f) => JSON.parse(readFileSync(f)));
const server = process.env.LIVE ? null : serve(8132, new URL("../site", import.meta.url).pathname);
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
    }, (({ scheme, ...o }) => ({ ...o, filters: scheme ? { scheme: [scheme] } : {} }))(want.options));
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
