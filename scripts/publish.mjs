// scripts/publish.mjs
// Write the markdown files a publication binds (MA-ADR-025), from the data
// make_data built: the manifest's `publication` (views.yaml's `files` and
// `queries`), the documents, and each document's path. A composition is
// laid out by src/core/compose.js, the same code the page would run, and
// each passage's references are written for the file being written
// (src/core/references.js).
//
//   node scripts/publish.mjs --data site/data --root PATH/TO/record [--check | --parity]
//
// Each file starts with a stamp naming the binding and its root, so a reader
// knows not to edit it and where its text lives. Without a flag it writes
// each file under --root. With --check it writes nothing and exits 1 if any
// file on disk differs from what it would write, printing the first
// differing lines: the staleness check `luria index --check` was, until
// luria retired the command. --parity compares the same way below each
// side's first-line GENERATED stamp, which is how a file luria still writes
// is checked against the one mantle would (ADR-010 point 4).
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { compose } from "../src/core/compose.js";
import { documentsList, generatedList } from "../src/core/compose-queries.js";
import { sqlLayout } from "../src/core/sql-layout.js";
import { rebase, relativePath } from "../src/core/references.js";
import { plainRow } from "../src/core/plain.js";
import { valuePages } from "../src/core/value-page.js";
import { schemeIndex } from "../src/core/scheme-index.js";
import { schemeDocument } from "../src/core/scheme-document.js";
import { recordDescription } from "../src/core/record-description.js";
import { docsIndex } from "../src/core/docs-index.js";
import { configurationReference } from "../src/core/configuration-reference.js";
import { chainMarkdown, fileLinks, outlineMarkdown } from "../src/core/graph-layout.js";
import { books, bookText, indexText } from "../src/core/journal-book.js";
import { placements } from "../src/core/documents.js";

const require = createRequire(import.meta.url);
const duckdb = require("@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs");
const dist = dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"));

const literal = (s) => `'${String(s).replaceAll("'", "''")}'`;

/**
 * The `terms` table a `sql` query reads (ADR-026): one row per term of each vocabulary, in declared order
 * (`position`), with the document that defines it (`code`) for a vocabulary read off a scheme.
 */
export function termsRows(vocabularies = {}) {
  return Object.entries(vocabularies).flatMap(([vocabulary, terms]) => terms.map((t, i) =>
    ({ vocabulary, position: i, value: t.value, label: t.label, blurb: t.blurb ?? "", code: t.code ?? null })));
}

async function open(data, vocabularies = {}, tables = {}) {
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: join(dist, "duckdb-mvp.wasm"), mainWorker: join(dist, "duckdb-node-mvp.worker.cjs") },
    eh: { mainModule: join(dist, "duckdb-eh.wasm"), mainWorker: join(dist, "duckdb-node-eh.worker.cjs") },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate(() => {});
  const con = db.connect();
  const shards = readdirSync(data).filter((f) => /^documents\.\d+\.parquet$/.test(f));
  const graph = ["nodes", "edges", "vals"].map((t) => `graph.${t}.parquet`);
  for (const f of [...shards, ...graph]) db.registerFileBuffer(f, readFileSync(join(data, f)));
  con.query(`CREATE TABLE docs AS SELECT * FROM read_parquet([${shards.map((f) => `'${f}'`).join(", ")}])`);
  // The graph tables a chain's or an outline's SQL reads (graph_sql.py), as the page's graph route loads them.
  for (const t of ["nodes", "edges", "vals"]) con.query(`CREATE TABLE ${t} AS SELECT * FROM 'graph.${t}.parquet'`);
  // A bound journal's entries (make_data.write_journals), for a journal-book binding.
  if (existsSync(join(data, "journal.entries.parquet"))) {
    db.registerFileBuffer("journal.entries.parquet", readFileSync(join(data, "journal.entries.parquet")));
    con.query("CREATE TABLE journal_entries AS SELECT * FROM 'journal.entries.parquet'");
  }
  // The export's citation sites (make_data.write_citations), for a publication that runs SQL.
  if (existsSync(join(data, "citations.parquet"))) {
    db.registerFileBuffer("citations.parquet", readFileSync(join(data, "citations.parquet")));
    con.query("CREATE TABLE citations AS SELECT * FROM 'citations.parquet'");
  }
  con.query("CREATE TABLE terms (vocabulary VARCHAR, position INTEGER, value VARCHAR, label VARCHAR, blurb VARCHAR, code VARCHAR)");
  const rows = termsRows(vocabularies);
  for (let i = 0; i < rows.length; i += 500) {
    const values = rows.slice(i, i + 500).map((r) => `(${literal(r.vocabulary)}, ${r.position}, ${literal(r.value)}, ` +
      `${literal(r.label)}, ${literal(r.blurb)}, ${r.code === null ? "NULL" : literal(r.code)})`);
    con.query(`INSERT INTO terms VALUES ${values.join(", ")}`);
  }
  // The record's `tables:`, in the order views.yaml gives them, so one may read another declared before it.
  // Materialized, not views: the data is fixed for the build, and a view is evaluated again by every query
  // of every page that reads it (a recursive closure 61 pages × a dozen queries over ran DuckDB out of memory).
  for (const [name, sql] of Object.entries(tables)) con.query(`CREATE TABLE ${name} AS ${sql}`);
  return con;
}

const rowsOf = (con, sql) => con.query(sql).toArray().map((r) => plainRow(r.toJSON()));

/** Each `documents` binding's documents and where each is written: [{binding, code, source, output}]. */
export function placed(con, publication) {
  const paths = new Map(rowsOf(con, "SELECT code, path FROM nodes").map((r) => [r.code, r.path]));
  return (publication.files ?? []).filter((f) => f.layout === "documents").flatMap((f) => placements(f,
    rowsOf(con, `SELECT code, frontmatter FROM docs WHERE scheme = ${literal(f.scheme)}`)
      .map((d) => ({ code: d.code, path: paths.get(d.code), frontmatter: JSON.parse(d.frontmatter) })))
    .map((p) => ({ binding: f, ...p })));
}

/**
 * Where each code is read from (`paths`, its source file) and, for a document a `documents` binding
 * writes, the file it is written to (`published`, source → output), so a reference lands on that file.
 */
function linking(con, publication) {
  const paths = new Map(rowsOf(con, "SELECT code, path FROM nodes").map((r) => [r.code, r.path]));
  publication.placed ??= placed(con, publication);
  const published = new Map(publication.placed.map((p) => [p.source, p.output]));
  const targets = new Map([...paths].map(([code, path]) => [code, published.get(path) ?? path]));
  return { paths, published, targets };
}

/**
 * A composition laid out once, for one surface: a file at `output`, its references relative to it, or the
 * site's page (`output` null), whose markdown pipeline routes codes and code files itself (markdown.js).
 * `term` is the vocabulary term a composition per term is laid out for (ADR-026).
 */
export function composed(con, publication, { root, output = null, term = null }) {
  const { paths, published, targets } = linking(con, publication);
  // A page's codes are left for the page to route; its other links and its images are written from the
  // repository's root, since its passages are kept in folders of their own.
  const frame = output ? { output, paths, published, site: publication.site ?? null } : { output: "", paths: new Map() };
  const link = (code) => (output ? relativePath(dirname(output) === "." ? "" : dirname(output), targets.get(code))
    : `#/doc/${encodeURIComponent(code)}`);
  const linked = (text, source) => rebase(text, { ...frame, source: source ?? output ?? "" });
  const entry = (code) => {
    const [row] = rowsOf(con, `SELECT code, title, frontmatter, body FROM docs WHERE code = ${literal(code)}`);
    if (!row) return null;
    const fm = JSON.parse(row.frontmatter);
    return { code, title: row.title, body: linked(row.body, paths.get(code)),
      parts: fm.parts ?? [], preface: fm.preface ?? [], query: fm.query ?? null, heading: fm.heading !== false };
  };
  const query = (name, _entry, t) => {
    const q = publication.queries[name];
    if (!q) return null;
    if (q.select === "generated") return generatedList(publication.generated, publication.files);
    if (q.select === "sql") {
      // `:term` is the page's term and `:vocabulary` the vocabulary it is a term of, as literals;
      // a query run with no term reads both as NULL.
      const sql = q.sql.replace(/:term\b/g, t ? literal(t.value) : "NULL")
        .replace(/:vocabulary\b/g, t?.vocabulary ? literal(t.vocabulary) : "NULL");
      // A row's text from a document (a transcluded section) links from that document: its `path` column.
      const rows = rowsOf(con, sql).map((r) => (r.path ? Object.fromEntries(Object.entries(r).map(([k, v]) =>
        [k, typeof v === "string" && k !== "path" ? rebase(v, { ...frame, source: r.path }) : v])) : r));
      return linked(sqlLayout(q, rows));
    }
    const where = [`scheme = ${literal(q.scheme)}`,
      ...(q.statuses ? [`status IN (${q.statuses.map(literal).join(", ")})`] : [])];
    return documentsList(rowsOf(con, `SELECT code, title FROM docs WHERE ${where.join(" AND ")} ORDER BY number, code`), link);
  };
  const start = root === "term" ? term.code : root;
  return compose(start, { entry, query }, term);
}

/** The text of one composition file (no `each`), stamped. */
export function write(con, publication, file) {
  return `${stamp(file)}\n\n${composed(con, publication, { root: file.root, output: file.output })}`;
}

/** Each page of a `pages:` binding, as the site fetches it: [{path, title, term, text}] (ADR-026). */
export function pages(con, publication) {
  const out = [];
  for (const page of publication.pages ?? []) {
    for (const term of page.terms ?? [null]) {
      const text = composed(con, publication, { root: page.root, term });
      out.push({ path: term ? `${page.name}/${term.value}.md` : `${page.name}.md`, name: page.name, term, text });
    }
  }
  return out;
}

const stamp = (file, term = null) => `<!-- GENERATED by \`mantle publish\` from ${term && file.root === "term" ? term.code
  : file.root}${term && file.root !== "term" ? ` for \`${term.value}\`` : ""} (views.yaml \`files.${file.name}\`) — ` +
  "edit the passages, not this file. -->";
/** A chain's or an outline's stamp: what luria declares it from, and the binding that writes it. */
const graphStamp = (file) => `<!-- GENERATED by \`mantle publish\` from luria.yaml's ` +
  (file.layout === "chain" ? `chain \`${file.view.name}\`` : `patterns ${file.view.patterns.map((p) => `\`${p.name}\``).join(", ")}`) +
  ` (views.yaml \`files.${file.name}\`) — edit the documents, not this file. -->`;

/** A journal book's stamp, or its index's: the journal's entries are what to edit. */
const journalStamp = (file) => `<!-- GENERATED by \`mantle publish\` from ${file.journal.dir}/ ` +
  `(views.yaml \`files.${file.name}\`) — edit the entries, not this file. -->`;

/** A journal's index and its books (luria's journal books), each entry's body linked in the book's frame. */
function journalFiles(con, publication, file) {
  const { paths, published } = linking(con, publication);
  const rows = rowsOf(con, `SELECT created, title, path, body, tags FROM journal_entries WHERE journal = ${literal(file.journal.name)}`)
    .map((r) => ({ ...r, tags: Array.from(r.tags ?? []) }));
  const grouped = books(file.journal, rows);
  // An entry's links are written in its book's frame, not its own file's: luria's `link --fix` links a
  // journal entry from where it renders (the journal's `output`), so a book reads them as written.
  const linker = (output) => (body) => rebase(body, { source: `${file.output}/README.md`, output, paths, published });
  const index = `${file.output}/README.md`;
  return [{ output: index, text: `${journalStamp(file)}\n\n${indexText(file.journal, grouped, linker(index))}` },
    ...Object.entries(grouped).map(([key, filed]) => {
      const output = `${file.output}/${key}.md`;
      return { output, text: `${journalStamp(file)}\n\n${bookText(file.journal, filed, linker(output))}` };
    })];
}

/** A written document's stamp: the document is what to edit. */
const documentStamp = (file, code) => `<!-- GENERATED by \`mantle publish\` from ${code} ` +
  `(views.yaml \`files.${file.name}\`) — edit the document, not this file. -->`;

const valueStamp = (file) => `<!-- GENERATED by \`mantle publish\` from ${file.scheme.prefix}'s \`${file.field.name}\` ` +
  `(views.yaml \`files.${file.name}\`) — edit the documents, not this file. -->`;

/** Every file one binding writes: [{output, text}]. A composition is one file; a value page one per value. */
export function outputs(con, publication, file, root = ".") {
  if (file.layout === "composition" && !file.each) return [{ output: file.output, text: write(con, publication, file) }];
  if (file.layout === "composition") {
    return file.terms.map((term) => {
      const output = file.output.replace("{term}", term.value);
      return { output, text: `${stamp(file, term)}\n\n${composed(con, publication, { root: file.root, output, term })}` };
    });
  }
  if (file.layout === "journal-book") return journalFiles(con, publication, file);
  // The page carries luria's own marker, as the page it replaces did, so no stamp is added.
  if (file.layout === "record-description") return [{ output: file.output, text: recordDescription(file.facts) }];
  if (file.layout === "docs-index") {
    const stub = file.stub ? readFileSync(join(root, file.stub), "utf8") : null;
    return [{ output: file.output, text: docsIndex(file, stub) }];
  }
  if (file.layout === "configuration-reference") {
    return [{ output: file.output, text: configurationReference(file.facts, file.output) }];
  }
  if (file.layout === "documents") {
    // Each document laid out as a composition rooted at itself, at the file it names.
    return (publication.placed ??= placed(con, publication)).filter((p) => p.binding.name === file.name)
      .map(({ code, output }) => ({ output, text: `${documentStamp(file, code)}\n\n${composed(con, publication,
        { root: code, output })}` }));
  }
  const paths = new Map(rowsOf(con, "SELECT code, path FROM nodes").map((r) => [r.code, r.path]));
  if (file.layout === "chain" || file.layout === "outline") {
    const { view } = file;
    const rows = rowsOf(con, view.sql);
    const opts = fileLinks(linking(con, publication).targets, file.output);
    const text = view.kind === "chain" ? chainMarkdown(view, rows, opts)
      : outlineMarkdown(view, rows, (view.counts ?? []).map((q) => Number(rowsOf(con, q)[0].n)), opts);
    return [{ output: file.output, text: `${graphStamp(file)}\n\n${text}` }];
  }
  // The scheme's index order: numbered documents by number, then temporary ones by date and file.
  const body = file.layout === "scheme-document" ? ", body" : "";
  const docs = rowsOf(con, `SELECT code, title, frontmatter${body} FROM docs WHERE scheme = ${literal(file.scheme.prefix)}`)
    .map((d) => ({ ...d, frontmatter: JSON.parse(d.frontmatter), path: paths.get(d.code) }))
    .sort((a, b) => order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0);
  if (file.layout === "scheme-document") {
    // Like an index, the stub's own GENERATED marker is the page's, so no stamp is added.
    const stub = file.scheme.stub ? readFileSync(join(root, file.scheme.stub), "utf8") : null;
    return [{ output: file.output, text: schemeDocument(file, docs, stub, paths) }];
  }
  if (file.layout === "scheme-index") {
    // The stub's prose is the page's, with its own GENERATED marker where luria's is, so no stamp is added.
    const stub = file.scheme.stub ? readFileSync(join(root, file.scheme.stub), "utf8") : null;
    return [{ output: file.output, text: schemeIndex(file, docs, stub, paths) }];
  }
  return valuePages(file, docs, paths).map((p) => ({ output: p.output, text: `${valueStamp(file)}\n\n${p.text}` }));
}

const order = (d) => {
  const n = /-(\d+)$/.exec(d.code);
  return n ? `0${n[1].padStart(12, "0")}` : `1${String(d.frontmatter.date ?? "")}\u0000${d.path.split("/").pop()}`;
};

/**
 * The pages in a value-page binding's directory, or a composition per term's, that no binding writes: a
 * retired value's or term's page, or a file someone wrote by hand where generated ones live. `written` is
 * every file the publication writes, so an index another binding writes beside the pages stays. The binding owns the directory (its `{term}` is in the
 * file name only), so these are its to sweep, as luria swept a view's directory. `.md` files only.
 */
export function orphans(root, file, written) {
  if (file.layout !== "value-page" && file.layout !== "journal-book" && !(file.layout === "composition" && file.each)) return [];
  // A journal-book's `output` is its directory; the others name a file in theirs.
  const dir = file.layout === "journal-book" ? file.output : dirname(file.output);
  if (!existsSync(join(root, dir))) return [];
  const mine = new Set(written);
  return readdirSync(join(root, dir)).filter((f) => f.endsWith(".md")).map((f) => `${dir}/${f}`)
    .filter((f) => !mine.has(f)).sort();
}

/** The text below a first-line GENERATED stamp, whoever wrote it. */
export function belowStamp(text) {
  const lines = text.split("\n");
  if (!lines[0].startsWith("<!-- GENERATED")) return text;
  return lines.slice(lines[1] === "" ? 2 : 1).join("\n");
}

async function main() {
  const { values } = parseArgs({ options: { data: { type: "string", default: "site/data" },
    root: { type: "string" }, check: { type: "boolean", default: false },
    parity: { type: "boolean", default: false }, pages: { type: "string" } } });
  const { publication = { files: [], queries: {} } } = JSON.parse(readFileSync(join(values.data, "manifest.json"), "utf8"));
  if (values.pages) {
    // The site's pages (ADR-026): each composition laid out here, at build time, and fetched by the page.
    const con = await open(values.data, publication.vocabularies, publication.tables);
    const out = pages(con, publication);
    for (const p of out) {
      mkdirSync(dirname(join(values.pages, p.path)), { recursive: true });
      writeFileSync(join(values.pages, p.path), p.text);
    }
    console.log(`publish: ${out.length} page(s) written to ${values.pages}`);
    return;
  }
  if (!values.root) throw new Error("--root names the record the files are written into");
  if (!publication?.files?.length) {
    console.log("publish: views.yaml binds no files; nothing to write");
    return;
  }
  const con = await open(values.data, publication.vocabularies, publication.tables);
  let stale = 0;
  const all = publication.files.map((file) => [file, outputs(con, publication, file, values.root)]);
  const written = all.flatMap(([, outs]) => outs.map((o) => o.output));
  for (const [file, outs] of all) {
    for (const gone of orphans(values.root, file, written)) {
      if (!values.check && !values.parity) {
        unlinkSync(join(values.root, gone));
        console.log(`publish: ${gone} removed: ${file.name} writes no page for it`);
      } else {
        stale += 1;
        console.log(`publish: ${gone} is in ${file.name}'s directory, and ${file.name} writes no page for it`);
      }
    }
    for (const out of outs) {
      const path = join(values.root, out.output);
      const onDisk = existsSync(path) ? readFileSync(path, "utf8") : null;
      const text = values.parity ? belowStamp(out.text) : out.text;
      const before = values.parity && onDisk !== null ? belowStamp(onDisk) : onDisk;
      if (!values.check && !values.parity) {
        if (before !== text) {
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, text);
        }
        console.log(`publish: ${out.output} ${before === text ? "unchanged" : "written"} (${file.name})`);
        continue;
      }
      if (before === text) {
        console.log(`publish: ${out.output} is current (${file.name})`);
        continue;
      }
      stale += 1;
      const a = (before ?? "").split("\n");
      const b = text.split("\n");
      const at = a.findIndex((line, i) => line !== b[i]);
      const first = at < 0 ? Math.min(a.length, b.length) : at;
      console.log(`publish: ${out.output} differs from what ${file.name} writes, from line ${first + 1}:`);
      for (let i = first; i < Math.min(first + 6, Math.max(a.length, b.length)); i += 1) {
        console.log(`  on disk: ${a[i] ?? "(end)"}\n  written: ${b[i] ?? "(end)"}`);
      }
    }
  }
  process.exit(stale ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
