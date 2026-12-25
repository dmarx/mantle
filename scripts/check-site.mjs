// scripts/check-site.mjs
// Check that a published site serves the built page and that a visitor's
// browser can use it (ADR-015). The Pages workflow runs it on the URL it
// just deployed; run it by hand on any mantle site:
//
//   node scripts/check-site.mjs --url https://dmarx.github.io/mantle/
//
// It opens, in Chromium, the docs' home when the site has docs, the list of
// views, the first list, the first
// document that list links to, a search when the site has an index, and the
// first chapter of the first manuscript when it publishes any.
// Each must reach render state `rendered`, and no request to the site's
// own origin may fail. Anything else fails the check and says which page,
// in which state, for which reason (DP-007). It counts what it opened, so
// a check that opened nothing can't pass (DP-009).
import { createRequire } from "node:module";
import { parseArgs } from "node:util";

const require = createRequire(import.meta.url);

async function settle(page, hash) {
  await page.goto(hash, { waitUntil: "load" });
  await page.waitForFunction(() => ["rendered", "error"].includes(document.querySelector("main")?.dataset.renderState),
    null, { timeout: 60000 }).catch(() => {});
  return page.evaluate(() => {
    const main = document.querySelector("main");
    return { state: main?.dataset.renderState ?? "no <main>", reason: main?.dataset.reason ?? "", title: document.title,
      text: (document.querySelector("#content")?.innerText ?? "").trim().length };
  });
}

export async function checkSite(url) {
  const base = url.endsWith("/") ? url : `${url}/`;
  const problems = [];
  const opened = [];
  const manifest = await fetch(new URL("data/manifest.json", base)).then(async (r) => {
    if (!r.ok) throw new Error(`data/manifest.json: HTTP ${r.status}. Is the site serving the built page (site/), not the repository?`);
    return r.json();
  }).catch((e) => { problems.push(e.message); return null; });
  if (!manifest) return { problems, opened };

  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: base });
  const origin = new URL(base).origin;
  page.on("response", (r) => { if (r.status() >= 400 && new URL(r.url()).origin === origin) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));

  const visit = async (label, hash) => {
    const got = await settle(page, `${base}${hash}`);
    opened.push(label);
    if (got.state !== "rendered" || !got.text) {
      problems.push(`${label} (${hash || "/"}): ${got.state}${got.reason ? `: ${got.reason}` : ""}${got.text ? "" : ", nothing shown"}`);
      return false;
    }
    console.log(`${label}: rendered, "${got.title}"`);
    return true;
  };
  // Every page runs the same shell: once one doesn't render, the rest won't say more.
  // A site with docs (views.yaml `docs`) opens on their home, and keeps its views at #/list.
  if (!(await visit(manifest.docs ? "docs home" : "views", ""))) { await browser.close(); return { problems, opened }; }
  if (manifest.docs) await visit("views", "#/list");
  const first = manifest.views.find((v) => v.n > 0);
  if (!first) problems.push("the manifest lists no view with documents: an empty site is not a published one");
  else {
    await visit(`list ${first.name}`, `#/list/${encodeURIComponent(first.name)}`);
    const code = await page.getAttribute("#content a[data-doc]", "data-doc").catch(() => null);
    if (!code) problems.push(`list ${first.name}: links to no document`);
    else await visit(`document ${code}`, `#/doc/${encodeURIComponent(code)}`);
  }
  if ((await fetch(new URL("search/manifest.json", base))).ok) await visit("search", "#/search?q=decision");
  // A site that publishes manuscripts (ADR-023): its first chapter must render too.
  const works = await fetch(new URL("data/manuscripts.json", base)).then((r) => (r.ok ? r.json() : null), () => null);
  const work = works?.works?.[0];
  if (work) await visit(`manuscript ${work.work}`, `#/manuscript/${encodeURIComponent(work.work)}/${encodeURIComponent(work.chapters[0].slug)}`);
  await browser.close();
  return { problems, opened };
}

async function main() {
  const { values } = parseArgs({ options: { url: { type: "string" } } });
  if (!values.url) { console.error("usage: node scripts/check-site.mjs --url URL"); process.exit(2); }
  const { problems, opened } = await checkSite(values.url);
  if (opened.length < 3 && !problems.length) problems.push(`opened only ${opened.length} page(s); a check that opens nothing proves nothing`);
  for (const p of problems) console.error(`FAIL ${p}`);
  console.log(`${values.url}: ${opened.length} page(s) opened, ${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
