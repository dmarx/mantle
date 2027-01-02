// scripts/serve.mjs
// A static server that behaves the way GitHub Pages does where it matters
// here: Range requests answered with 206, a ten-minute max-age with an ETag,
// and gzip for text types. Whether Pages also gzips `.wasm` is unverified,
// so it is a switch (`gzipWasm`) and the measurement reports both.
//
//   node serve.mjs [port] [dir]
//
// `tally`, when given, counts the bytes each response sends, so a
// measurement can count what the origin served rather than infer it.
// `fresh` has nothing kept by the browser, and `first` may answer a request itself (dev.mjs).
import { createServer } from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const types = {
  ".html": "text/html", ".js": "text/javascript", ".wasm": "application/wasm",
  ".parquet": "application/octet-stream", ".json": "application/json",
  // A record's images and a site's other files, as Pages types them. A browser sniffs a raster image
  // served untyped, but never an SVG: untyped, it is not drawn at all.
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".gif": "image/gif", ".webp": "image/webp", ".css": "text/css", ".md": "text/markdown",
};
const gzipped = new Map(); // path -> gzip bytes, built once per file

export function serve(port, root, { gzipWasm = true, tally = null, fresh = false, first = null } = {}) {
  const dir = resolve(root); // a relative "." would fail the containment check below
  const textual = new Set([".html", ".js", ".json", ".svg", ".css", ".md", ...(gzipWasm ? [".wasm"] : [])]);
  const count = (res, bytes) => {
    if (!tally) return;
    const where = new URL(res.req.url, "http://x").pathname;
    res.on("finish", () => {
      tally.bytes += bytes; tally.responses += 1;
      if (tally.byPath) tally.byPath[where] = (tally.byPath[where] ?? 0) + bytes;
    });
  };
  return createServer((req, res) => {
    if (first?.(req, res)) return;
    const url = new URL(req.url, "http://x");
    let path = normalize(join(dir, decodeURIComponent(url.pathname)));
    if (!path.startsWith(normalize(dir))) { res.writeHead(403).end(); return; }
    if (url.pathname.endsWith("/")) path = join(path, "index.html");
    let stat;
    try { stat = statSync(path); } catch { res.writeHead(404).end("not found"); return; }
    const { size, mtimeMs } = stat;
    const ext = extname(path);
    const etag = `"${size.toString(16)}-${Math.floor(mtimeMs).toString(16)}"`;
    const headers = { "content-type": types[ext] ?? "application/octet-stream", "accept-ranges": "bytes",
      "cache-control": fresh ? "no-store" : "max-age=600", etag, "last-modified": new Date(mtimeMs).toUTCString() };
    if (req.headers["if-none-match"] === etag) { count(res, 0); res.writeHead(304, headers).end(); return; }

    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    if (range) {
      const start = range[1] === "" ? size - Number(range[2]) : Number(range[1]);
      const end = Math.min(range[1] === "" || range[2] === "" ? size - 1 : Number(range[2]), size - 1);
      if (start > end) { res.writeHead(416, { "content-range": `bytes */${size}` }).end(); return; }
      const length = end - start + 1;
      res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": length });
      if (req.method === "HEAD") { res.end(); return; }
      count(res, length);
      createReadStream(path, { start, end }).pipe(res);
      return;
    }
    if (!fresh && textual.has(ext) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
      const key = `${path}:${etag}`;
      if (!gzipped.has(key)) gzipped.set(key, gzipSync(readFileSync(path)));
      const body = gzipped.get(key);
      res.writeHead(200, { ...headers, "content-encoding": "gzip", "content-length": body.length });
      if (req.method === "HEAD") { res.end(); return; }
      count(res, body.length);
      res.end(body);
      return;
    }
    res.writeHead(200, { ...headers, "content-length": size });
    if (req.method === "HEAD") { res.end(); return; }
    count(res, size);
    createReadStream(path).pipe(res);
  }).listen(port);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.argv[2] ?? 8000);
  const dir = process.argv[3] ?? "site";
  serve(port, dir);
  console.log(`serving ${dir} on http://localhost:${port}/`);
}
