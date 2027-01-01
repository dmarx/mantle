#!/usr/bin/env node
// src/mcp/server.js
// The record server: a published mantle site (or a local build of one),
// queried by an agent over the Model Context Protocol, with the site's own
// code (src/mcp/record.js), so it gives the site's answers.
//
//   node src/mcp/server.js --source https://dmarx.github.io/nucleation/
//   node src/mcp/server.js --source site/            # a local build (scripts/build-site.sh)
//
// MANTLE_SOURCE is the default source, MANTLE_CACHE the cache directory
// (default ~/.cache/mantle-mcp), MANTLE_REFRESH how often, in seconds, the
// site is re-checked for a newer build (default 300).
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ENGINES } from "../core/engines.js";
import { serve } from "./protocol.js";
import { MAX_SIZE, SEARCH_PAGE, openRecord } from "./record.js";
import { defaultCache, openSource } from "./source.js";

const code = (what) => ({ type: "string", description: what });
const ASOF = "Every answer carries `asOf`: the build it was read from (its commit and date when the build has them).";

/** The tools, each a method of the record. Options and their limits are the site's (src/core/search-route.js). */
export function toolsFor(record) {
  return [
    {
      name: "search",
      description: "Search the record as its site does: `blink8m` by meaning (the default) `bm25` by keyword (stemmed terms), or `hybrid`, the two rankings fused. "
        + "Filter to one `scheme`, to documents within `hops` (1 or 2) links of `near`, or rank by similarity to a document (`like`, Blink8M only). "
        + "`boost` lifts a document by 0.3 of its best-scoring linked neighbour (Blink8M only). Results page by `page` (10 a page, as on the site). "
        + `An empty result says why. ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, properties: {
        query: { type: "string", description: "What to search for. Required unless `like` is given." },
        engine: { type: "string", enum: Object.keys(ENGINES), description: "blink8m: by meaning (default). bm25: by keyword. hybrid: both, by reciprocal rank fusion." },
        like: code("A document's code: rank documents by similarity to it (Blink8M)."),
        scheme: code("Only documents of this scheme (ADR, CLAIM, …); `list` names them."),
        filters: { type: "object", description: "Only documents these keep, as {\"scheme\": [\"CLAIM\", \"ARG\"], \"status\": [\"Active\"]}: any of the values of each. "
          + "The fields are the site's (`scheme`, and those its views.yaml names); one it doesn't offer is refused with those it does." },
        boost: { type: "boolean", description: "Lift by links (Blink8M only)." },
        near: code("A document's code: only documents within `hops` links of it."),
        hops: { type: "integer", enum: [1, 2], description: "How many links from `near` (default 2)." },
        page: { type: "integer", minimum: 1, description: "Which page of results (default 1)." },
        size: { type: "integer", minimum: 1, maximum: MAX_SIZE, description: `Results a page (default ${SEARCH_PAGE}, the site's).` },
      } },
      run: (a) => record.search(a),
    },
    {
      name: "show",
      description: `One document: its scheme, title, status, date, frontmatter (every field it sets) and markdown body, and how many links it has each way. ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, required: ["code"], properties: { code: code("The document's code, e.g. CLAIM-241.") } },
      run: (a) => record.show(a),
    },
    {
      name: "links",
      description: "Every typed link of a document, both ways: `out` links its own fields make, and `in` links other documents make to it "
        + "(derived by the build: no source file records them, so grep over the sources misses them). "
        + `Narrow by \`relation\` or \`direction\`; \`relations\` counts every relation it has. ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, required: ["code"], properties: {
        code: code("The document's code."),
        relation: code("Only links by this relation (a field name, e.g. bears_on)."),
        direction: { type: "string", enum: ["out", "in"], description: "out: from this document; in: to it." },
      } },
      run: (a) => record.links(a),
    },
    {
      name: "list",
      description: "With no arguments: the record's schemes (each a list view, with its count, sorts and filters), term indexes and graph views. "
        + "With `scheme`: one page (50 rows) of that scheme's list, as the site shows it, sorted by `sort` (`dir` asc or desc) and filtered by "
        + `one \`field\` = \`value\` the view filters on (e.g. status = Active). ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, properties: {
        scheme: code("The scheme whose list to read."),
        sort: code("A sort the view declares (default number)."),
        dir: { type: "string", enum: ["asc", "desc"] },
        field: code("A field the view filters on (with `value`)."),
        value: code("The value of `field` to keep."),
        page: { type: "integer", minimum: 1 },
      } },
      run: (a) => record.list(a),
    },
    {
      name: "terms",
      description: `A term index (\`list\` names them): with \`field\` alone, its terms and how many documents carry each; with \`value\`, one page of those documents. ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, required: ["field"], properties: {
        field: code("The indexed field, e.g. tags."),
        value: code("One term of it."),
        page: { type: "integer", minimum: 1 },
      } },
      run: (a) => record.terms(a),
    },
    {
      name: "graph",
      description: `A graph view (\`list\` names them): a chain or a pattern outline the record declares, as the markdown the site renders. ${ASOF}`,
      inputSchema: { type: "object", additionalProperties: false, required: ["name"], properties: { name: code("The graph view's name.") } },
      run: (a) => record.graph(a),
    },
  ];
}

function version() {
  try {
    return JSON.parse(readFileSync(new URL("../../package.json", import.meta.url))).version ?? "0.0.0";
  } catch { return "0.0.0"; }
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const { values } = parseArgs({ args: argv, options: {
    source: { type: "string", default: env.MANTLE_SOURCE }, cache: { type: "string", default: defaultCache(env) },
    refresh: { type: "string", default: env.MANTLE_REFRESH ?? "300" } } });
  const refresh = Number(values.refresh);
  if (!Number.isFinite(refresh) || refresh < 0) throw new Error(`refresh \`${values.refresh}\` is not a number of seconds`);
  const source = openSource(values.source, { cache: values.cache });
  const record = openRecord(source, { refresh: refresh * 1000 });
  process.stderr.write(`mantle record server: ${source.where} (${source.kind}${source.kind === "site" ? `, cached in ${values.cache}` : ""})\n`);
  await serve({
    tools: toolsFor(record),
    info: { name: "mantle-record", version: version() },
    instructions: `Queries the published record at ${source.where} with its site's own search and data. `
      + "Before saying the record holds nothing on a subject, search it both ways (blink8m and bm25, or hybrid for both at once), and read a document's links: "
        + "`in` links are recorded only on the other document, so reading its source file misses them.",
  });
}

// Run when started as a program (directly, or through the package's `mantle-mcp` bin link), not when imported.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`mantle record server: ${error?.message ?? error}\n`);
    process.exit(1);
  });
}
