// src/mcp/source.js
// Where the record server reads a published site from: its URL, or a local
// build directory (what scripts/build-site.sh writes to site/). Either way
// it hands out a *snapshot*: one build of the site, named by a hash of its
// two manifests, with
// - `fetch`, for src/search.js, which runs the site's search unchanged over
//   it: a local build is read from disk; a site's files are fetched as the
//   page fetches them (the same paths and Range requests) and kept on disk
//   under the build's name, so a later query, or a restart, asks the network
//   for nothing it has seen;
// - `file`, a local path to a data file, fetched whole the first time, for
//   DuckDB to read (src/mcp/engine.js);
// - `searcher()` and `engine()`, which open the search and DuckDB over those;
// - `asOf`, what an answer from this build is "as of".
// A new build gets a new directory, and builds older than the last two are
// removed. Nothing is ever served from a build other than the one the
// manifests name, so an answer never mixes two builds.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { readFile, open as openFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { connect as connectSearch } from "../search.js";
import { connect as connectEngine } from "./engine.js";

export const DATA_MANIFEST = "data/manifest.json";
export const SEARCH_MANIFEST = "search/manifest.json";

/** The default cache directory: MANTLE_CACHE, else $XDG_CACHE_HOME/mantle-mcp, else ~/.cache/mantle-mcp. */
export function defaultCache(env = process.env) {
  return env.MANTLE_CACHE || join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), "mantle-mcp");
}

const isURL = (where) => /^https?:\/\//i.test(where);

/** A directory name for a site URL: its host and path, nothing a filesystem minds. */
export function slugOf(url) {
  const u = new URL(url);
  return `${u.host}${u.pathname}`.replace(/[^A-Za-z0-9.-]+/g, "_").replace(/_+$/, "");
}

/** `bytes=a-b` as [a, b], or null for no Range header. Anything else is refused: search.js asks for nothing else. */
export function rangeOf(init) {
  const h = init?.headers;
  const raw = h ? (typeof h.get === "function" ? h.get("Range") : h.Range ?? h.range) : null;
  if (raw == null) return null;
  const m = /^bytes=(\d+)-(\d+)$/.exec(raw);
  if (!m) throw new Error(`Range \`${raw}\` is not one the record server reads (bytes=a-b)`);
  return [Number(m[1]), Number(m[2])];
}

/** A request's site-relative path ("search/tokens.bin") and query string ("?t=5"). */
function pathOf(url) {
  const u = new URL(url, "http://site.invalid/");
  return { path: decodeURIComponent(u.pathname.slice(1)), query: u.search };
}

const respond = (bytes, status) => new Response(bytes, { status });

/** A snapshot with what src/mcp/record.js opens over its files. */
const opening = (snap) => ({ ...snap,
  searcher: () => connectSearch("search/", { fetch: snap.fetch }),
  engine: () => connectEngine((file) => snap.file(`data/${file}`)) });

function writeAtomic(file, bytes) {
  mkdirSync(join(file, ".."), { recursive: true });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, bytes);
  renameSync(tmp, file);
}

function buildId(dataBytes, searchBytes) {
  const h = createHash("sha256").update(dataBytes);
  if (searchBytes) h.update("\0").update(searchBytes);
  return h.digest("hex").slice(0, 16);
}

function asOfFrom(manifest, where, served) {
  const build = manifest.build ?? {};
  const asOf = { source: where, ...build, ...(served ? { served } : {}), checked: new Date().toISOString() };
  if (!build.commit && !build.exported) {
    asOf.note = `this build carries no build stamp (it was built before mantle wrote one into ${DATA_MANIFEST}); `
      + `\`served\` is when ${served ? "the server says" : "the file system says"} the manifest last changed`;
  } else if (!build.commit) {
    asOf.note = "the record was not a git checkout when it was built, so the build names no commit; `exported` is when it was read";
  }
  return asOf;
}

/**
 * Open a source: a site URL (https://…/, the page's directory) or a local build directory.
 * `cache` is where a site's files are kept (defaultCache()); `fetch` is the network's.
 */
export function openSource(where, { cache = defaultCache(), fetch = (...a) => globalThis.fetch(...a), keep = 2 } = {}) {
  if (!where) throw new Error("no source: give a site URL or a build directory (--source, or MANTLE_SOURCE)");
  return isURL(where) ? siteSource(where.endsWith("/") ? where : `${where}/`, { cache, fetch, keep }) : dirSource(resolve(where));
}

function dirSource(dir) {
  if (!existsSync(join(dir, DATA_MANIFEST))) {
    throw new Error(`${dir} is not a built site: it has no ${DATA_MANIFEST} (scripts/build-site.sh writes one to site/)`);
  }
  const local = (path) => {
    const file = join(dir, path);
    if (!file.startsWith(dir)) throw new Error(`${path} is outside the build directory`);
    return file;
  };
  async function snapshot() {
    const dataBytes = await readFile(local(DATA_MANIFEST));
    const searchBytes = existsSync(local(SEARCH_MANIFEST)) ? await readFile(local(SEARCH_MANIFEST)) : null;
    const data = JSON.parse(dataBytes);
    const served = statSync(local(DATA_MANIFEST)).mtime.toISOString();
    return opening({
      id: buildId(dataBytes, searchBytes), data, search: searchBytes ? JSON.parse(searchBytes) : null,
      asOf: asOfFrom(data, dir, served), site: null,
      async fetch(url, init) {
        const { path } = pathOf(url);
        const range = rangeOf(init);
        const file = local(path);
        if (!existsSync(file)) return respond(null, 404);
        if (!range) return respond(await readFile(file), 200);
        const fh = await openFile(file);
        try {
          const n = range[1] - range[0] + 1;
          const buf = Buffer.alloc(n);
          const { bytesRead } = await fh.read(buf, 0, n, range[0]);
          return bytesRead ? respond(buf.subarray(0, bytesRead), 206) : respond(null, 416);
        } finally { await fh.close(); }
      },
      async file(path) {
        const file = local(path);
        if (!existsSync(file)) throw new Error(`${path}: not in the build directory ${dir}`);
        return file;
      },
    });
  }
  return { kind: "directory", where: dir, snapshot };
}

function siteSource(site, { cache, fetch, keep }) {
  const root = join(cache, slugOf(site));
  async function get(path, init) {
    const res = await fetch(site + path, { ...init, cache: "no-store" });
    return res;
  }
  async function snapshot() {
    const [dataRes, searchRes] = await Promise.all([get(DATA_MANIFEST), get(SEARCH_MANIFEST)]);
    if (!dataRes.ok) throw new Error(`${site}${DATA_MANIFEST}: HTTP ${dataRes.status}; is ${site} a mantle site?`);
    const dataBytes = Buffer.from(await dataRes.arrayBuffer());
    // A site built without a search index has none; that is said when a search is asked for, not here.
    const searchBytes = searchRes.ok ? Buffer.from(await searchRes.arrayBuffer()) : null;
    const id = buildId(dataBytes, searchBytes);
    const dir = join(root, id);
    writeAtomic(join(dir, DATA_MANIFEST), dataBytes);
    if (searchBytes) writeAtomic(join(dir, SEARCH_MANIFEST), searchBytes);
    prune(root, dir, keep);
    const data = JSON.parse(dataBytes);
    const pending = new Map(); // cache key -> promise, so one file is fetched once however many ask
    const once = (key, f) => {
      if (!pending.has(key)) pending.set(key, f().finally(() => pending.delete(key)));
      return pending.get(key);
    };
    const whole = (path) => join(dir, path);
    const ranged = (path, [a, b]) => join(dir, `${path}@${a}-${b}`);
    async function download(path) {
      const file = whole(path);
      if (existsSync(file)) return { status: 200, file };
      return once(file, async () => {
        const res = await get(path);
        if (!res.ok) return { status: res.status };
        writeAtomic(file, Buffer.from(await res.arrayBuffer()));
        return { status: 200, file };
      });
    }
    return opening({
      id, data, search: searchBytes ? JSON.parse(searchBytes) : null,
      asOf: asOfFrom(data, site, dataRes.headers.get("last-modified") ? new Date(dataRes.headers.get("last-modified")).toISOString() : null),
      site, cacheDir: dir,
      async fetch(url, init) {
        const { path, query } = pathOf(url);
        const range = rangeOf(init);
        if (existsSync(whole(path))) {
          const bytes = await readFile(whole(path));
          return range ? respond(bytes.subarray(range[0], range[1] + 1), 206) : respond(bytes, 200);
        }
        if (!range) {
          const got = await download(path);
          return got.file ? respond(await readFile(got.file), 200) : respond(null, got.status);
        }
        const file = ranged(path, range);
        if (existsSync(file)) return respond(await readFile(file), 206);
        const got = await once(file, async () => {
          // The page's own request: the same path, query string and Range, so the server answers it as it answers the page.
          const res = await get(path + query, { headers: { Range: `bytes=${range[0]}-${range[1]}` } });
          if (res.status !== 206) return { status: res.status };
          writeAtomic(file, Buffer.from(await res.arrayBuffer()));
          return { status: 206, file };
        });
        return got.file ? respond(await readFile(got.file), 206) : respond(null, got.status);
      },
      async file(path) {
        const got = await download(path);
        if (!got.file) throw new Error(`${site}${path}: HTTP ${got.status}`);
        return got.file;
      },
    });
  }
  return { kind: "site", where: site, snapshot };
}

// The `keep` builds most recently opened stay (the current one always); older ones are removed. A
// directory whose name is not a build id is left alone.
function prune(root, current, keep) {
  const now = new Date();
  utimesSync(current, now, now);
  const builds = readdirSync(root).filter((name) => /^[0-9a-f]{16}$/.test(name))
    .map((name) => ({ dir: join(root, name), t: statSync(join(root, name)).mtimeMs }))
    .sort((x, y) => y.t - x.t);
  for (const { dir } of builds.slice(Math.max(1, keep))) if (dir !== current) rmSync(dir, { recursive: true, force: true });
}
