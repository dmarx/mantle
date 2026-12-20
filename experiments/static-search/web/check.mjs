// experiments/static-search/web/check.mjs
// Does the page give the reference's answers? Every query in
// out/expected.json (written by build_site.py from reference.py) is run
// through the page's own search; token ids, probed clusters and result
// codes must be equal, and scores within 1e-9.
//
//   node check.mjs                    # serves this directory locally
//   LIVE=https://dmarx.github.io/mantle/static-search/ node check.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { serve } from "./serve.mjs";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? "playwright");
const expected = JSON.parse(readFileSync(process.argv[2] ?? "../out/expected.json"));
const server = process.env.LIVE ? null : serve(8132, ".");
const url = process.env.LIVE ?? "http://localhost:8132/";
const browser = await chromium.launch();
let failures = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("page error:", e.message));
  await page.goto(url);
  await page.waitForFunction(() => Boolean(window.__mantle));
  for (const want of expected) {
    const got = await page.evaluate(async (q) => {
      const { search } = await window.__mantle.engine;
      const { ids, clusters, results } = await search(q);
      return { ids, clusters, results };
    }, want.query);
    const problems = [];
    if (JSON.stringify(got.ids) !== JSON.stringify(want.ids)) problems.push("token ids");
    if (JSON.stringify(got.clusters) !== JSON.stringify(want.clusters)) problems.push("clusters");
    if (JSON.stringify(got.results.map((r) => r[0])) !== JSON.stringify(want.results.map((r) => r[0]))) problems.push("result codes");
    else if (got.results.some((r, i) => Math.abs(r[2] - want.results[i][2]) > 1e-9 || r[1] !== want.results[i][1])) problems.push("titles or scores");
    if (problems.length) {
      failures += 1;
      console.log(`MISMATCH (${problems.join(", ")}): ${JSON.stringify(want.query)}\n  want ${JSON.stringify(want.results.map((r) => r[0]))}\n  got  ${JSON.stringify(got.results.map((r) => r[0]))}`);
    }
  }
  console.log(`${expected.length - failures}/${expected.length} queries agree with the reference`);
} finally {
  await browser.close();
  server?.close();
}
process.exit(failures ? 1 : 0);
