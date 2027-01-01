// src/mcp/record.js
// A published record, asked what its site is asked: the record server's
// tools (src/mcp/server.js), each answered by the page's own code over one
// build of the site. Where the build is read from is the source's: a directory
// or a URL for the server (src/mcp/source.js), the page's own site for a
// conversation in it (src/page-record.js). Search is src/search.js, over the
// site's index files; documents, links, lists, term indexes and graph views
// are src/core's queries, run by the DuckDB-WASM the source opens.
// Every option is the site's, read and refused by the site's own parsers
// (core/search-route.js, core/view.js), so nothing here can rank, filter
// or refuse differently from the page. Every answer carries `asOf`.
import { ENGINES } from "../core/engines.js";
import { emptyReason, parseSearch, searchHref, searchOptions } from "../core/search-route.js";
import { docQuery, graphNamed, graphQueries, linksQuery, listHref, listQuery, parseRoute, viewNamed } from "../core/view.js";
import { termHref, termIndexNamed, termQuery } from "../core/terms.js";
import { chainMarkdown, outlineMarkdown } from "../core/graph-layout.js";
import { once } from "../core/once.js";

/** The site's page size for search results (main.js numbers results by tens). */
export const SEARCH_PAGE = 10;
export const MAX_SIZE = 50;
const DIRECTIONS = ["out", "in"];

/**
 * A record over a source. Each call re-reads the manifests when the last
 * read is older than `refresh` ms, and moves to a new build when they
 * changed; until then it answers from the build it has.
 */
export function openRecord(source, { refresh = 5 * 60_000, now = () => Date.now() } = {}) {
  let current = null;
  async function build() {
    if (current && now() - current.checked < refresh) return current;
    let snap;
    try {
      snap = await source.snapshot();
    } catch (error) {
      if (!current) throw error;
      // The build in hand still answers, and says it could not be re-checked (DP-007).
      current.stale = `could not re-check ${source.where} for a newer build: ${error.message}`;
      current.checked = now();
      return current;
    }
    if (!current || current.snap.id !== snap.id) {
      current = {
        snap,
        search: once(() => {
          if (!snap.search) throw new Error(`${source.where} was built without a search index, so it has no search; list and show still work`);
          return snap.searcher();
        }),
        engine: once(() => snap.engine()),
      };
    } else current.snap.asOf.checked = snap.asOf.checked;
    current.stale = null;
    current.checked = now();
    return current;
  }
  const href = (b, hash) => (b.snap.site ? `${b.snap.site}${hash}` : hash);
  const asOf = (b) => ({ ...b.snap.asOf, ...(b.stale ? { stale: b.stale } : {}) });
  const answer = (b, body) => ({ asOf: asOf(b), ...body });

  async function documentRow(b, code) {
    const [doc] = await (await b.engine()).rows(docQuery(code, b.snap.data));
    if (!doc) throw new Error(`no document has code \`${code}\``);
    return doc;
  }

  return {
    source,

    /** search(query | like, engine, scheme, filters, boost, near, hops, page, size): the site's search, its options and its refusals. */
    async search({ query = "", engine = "blink8m", like = null, scheme = null, filters = {}, boost = false, near = null, hops = 2, page = 1, size = SEARCH_PAGE } = {}) {
      const b = await build();
      // The site's own route parser reads the options, so an option the site refuses is refused here, in its words.
      const picked = Object.fromEntries(Object.entries({ ...filters, ...(scheme ? { scheme } : {}) }).map(([k, v]) => [k, [v].flat().map(String)]));
      const state = parseSearch(searchHref(parseSearch("#/search"), { engine, q: query ?? "", like, filters: picked, boost: Boolean(boost), near, hops, page }));
      const lost = Object.keys(picked).find((k) => picked[k].length && !state.filters[k]);
      if (lost) throw new Error(`\`${lost}\` is not a filter: it is an option of the search itself`);
      if (!state.q && !state.like) throw new Error("give a `query`, or `like` (a code): the site runs no search without one");
      if (!Number.isInteger(size) || size < 1 || size > MAX_SIZE) throw new Error(`size \`${size}\` is not a whole number from 1 to ${MAX_SIZE}`);
      const s = await b.search();
      const r = await s.search({ ...searchOptions(state), size });
      const reason = emptyReason(state, r);
      return answer(b, {
        engine: state.like ? "blink8m" : state.engine, engineName: ENGINES[state.like ? "blink8m" : state.engine],
        ...(state.engine === "bm25" && !state.like ? { terms: r.ids } : {}),
        total: r.total, page: state.page, pages: r.pages, size,
        results: r.results.map(([code, title, score]) => ({ code, title, score })),
        ...(reason ? { why: reason } : !r.total ? { why: `no document matches${Object.entries(state.filters).map(([k, v]) => ` with ${k} ${v.join(" or ")}`).join(" and")}${state.near ? ` within ${state.hops} link${state.hops > 1 ? "s" : ""} of ${state.near}` : ""}` } : {}),
        ...(size === SEARCH_PAGE ? { href: href(b, searchHref(state)) } : {}),
      });
    },

    /** show(code): the document, its frontmatter parsed, its body as markdown, and how many links it has each way. */
    async show({ code }) {
      const b = await build();
      const doc = await documentRow(b, code);
      const links = await (await b.engine()).rows(linksQuery(code, b.snap.data));
      const counts = Object.fromEntries(DIRECTIONS.map((d) => [d, links.filter((l) => l.dir === d).length]));
      return answer(b, {
        code: doc.code, scheme: doc.scheme, number: doc.number, title: doc.title, status: doc.status, date: doc.date,
        frontmatter: JSON.parse(doc.frontmatter), body: doc.body, links: counts, href: href(b, `#/doc/${encodeURIComponent(doc.code)}`),
      });
    },

    /**
     * links(code, relation?, direction?): every typed link of a document, both ways. `in` links are
     * derived: no source records them, the build computed them from the other end's fields, and
     * each carries the name its declared converse gives it here.
     */
    async links({ code, relation = null, direction = null }) {
      const b = await build();
      if (direction != null && !DIRECTIONS.includes(direction)) throw new Error(`direction \`${direction}\` is neither out nor in`);
      const doc = await documentRow(b, code);
      const all = await (await b.engine()).rows(linksQuery(code, b.snap.data));
      const relations = {};
      for (const l of all) (relations[l.relation] ??= { out: 0, in: 0 })[l.dir] += 1;
      const shown = all.filter((l) => (relation == null || l.relation === relation) && (direction == null || l.dir === direction));
      const body = {
        code: doc.code, title: doc.title, relations,
        // `reading`: how the link reads from this document, an `in` link as the converse its
        // relation declares (readings.py, luria ADR-174); absent when it has none.
        links: shown.map((l) => ({ dir: l.dir, relation: l.relation, ...(l.reading ? { reading: l.reading } : {}),
          code: l.other, title: l.other_title })),
      };
      if (!shown.length) {
        body.why = !all.length ? `nothing links ${code} and it links nothing`
          : `no ${direction ?? ""}${direction ? " " : ""}link${relation ? ` by \`${relation}\`` : ""}; its relations are ${Object.keys(relations).join(", ")}`;
      }
      return answer(b, body);
    },

    /**
     * list(): the record's views, term indexes and graph views. list(scheme, …): one page of a scheme's
     * view, sorted and filtered as the site's list is (one filter at a time, by a field the view filters on).
     */
    async list({ scheme = null, sort = null, dir = "asc", field = null, value = null, page = 1 } = {}) {
      const b = await build();
      const m = b.snap.data;
      if (scheme == null) {
        if (field != null || value != null || sort != null) throw new Error("name a `scheme` to sort or filter its list");
        return answer(b, {
          views: m.views.map((v) => ({
            scheme: v.scheme, title: v.title, blurb: v.blurb, n: v.n, sorts: v.sorts, columns: v.columns.map((c) => c.name),
            filters: v.filters.map((f) => ({ field: f.field, label: f.label, values: f.values.map((x) => ({ value: x.value, n: x.n })) })),
          })),
          terms: (m.terms ?? []).map((t) => ({ field: t.field, title: t.title, values: t.values.length })),
          graphs: (m.graphs ?? []).map((g) => ({ name: g.name, title: g.title, kind: g.kind })),
          schemes: m.schemes,
        });
      }
      if ((field == null) !== (value == null)) throw new Error("a filter is a `field` and a `value`; give both or neither");
      const view = viewNamed(m, scheme);
      const hash = listHref({ view: view.name, sort: sort ?? (view.sorts.includes("number") ? "number" : view.sorts[0]), dir, page,
        filter: field != null ? { field, value: String(value) } : null });
      const state = parseRoute(hash, m); // the site's route parser refuses a sort, filter or page it would refuse
      const q = listQuery(state, m);
      const rows = q.sql ? await (await b.engine()).rows(q) : [];
      return answer(b, { scheme: view.scheme, title: view.title, total: q.total, page: state.page, pages: q.pages,
        sort: state.sort, dir: state.dir, filter: state.filter, rows, href: href(b, hash) });
    },

    /** terms(field): a term index's terms. terms(field, value, page): one page of the documents carrying a term. */
    async terms({ field, value = null, page = 1 }) {
      const b = await build();
      const m = b.snap.data;
      const index = termIndexNamed(m, field);
      if (value == null) {
        return answer(b, { field: index.field, title: index.title,
          values: index.values.map((v) => ({ value: v.value, label: v.label, n: v.n, ...(v.code ? { code: v.code } : {}) })),
          href: href(b, termHref({ field: index.field })) });
      }
      const hash = termHref({ field: index.field, value: String(value), page });
      const state = parseRoute(hash, m);
      const q = termQuery(state, m);
      const rows = q.sql ? await (await b.engine()).rows(q) : [];
      return answer(b, { field: index.field, value: state.value, total: q.total, page: state.page, pages: q.pages, rows, href: href(b, hash) });
    },

    /** graph(name): a graph view (a chain or a pattern outline), as the markdown the site renders for it. */
    async graph({ name }) {
      const b = await build();
      const view = graphNamed(b.snap.data, name);
      const engine = await b.engine();
      const q = graphQueries(view);
      for (const step of q.load) await engine.rows(step);
      const rows = await engine.rows(q.rows);
      const counts = [];
      for (const c of q.counts) counts.push(Number((await engine.rows(c))[0].n));
      const link = (code) => href(b, `#/doc/${encodeURIComponent(code)}`);
      const markdown = view.kind === "chain" ? chainMarkdown(view, rows, { link }) : outlineMarkdown(view, rows, counts, { link });
      return answer(b, { name: view.name, title: view.title, kind: view.kind, rows: rows.length, markdown, href: href(b, `#/graph/${encodeURIComponent(view.name)}`) });
    },
  };
}
