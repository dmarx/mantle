// src/core/neighbourhood.js
// A document among what it is linked to, as its page draws it (ADR-029):
// which documents are in the graph, what each looks like, and what a reader
// can adjust. strata-g's exported viewer, `<strata-g-graph>`, places and
// draws them; this makes the data it takes. `graph` is the settings views.yaml gives the
// document's scheme (mantle/neighbourhood.py). Nothing here reads the DOM.

import { fnv1a, pillOf } from "./view.js";

const text = (v) => `'${String(v).replaceAll("'", "''")}'`;
const name = (v) => `"${String(v).replaceAll('"', '""')}"`;
const listed = (values) => values.map(text).join(", ");

/**
 * The links among `codes`, each pair once whatever it is linked by. With `cites`, a citation is a link too, unless
 * it is of a relation the graph hides: luria counts a code in a frontmatter field as cited.
 */
export function amongQuery(codes, graph, cites = false) {
  const hides = graph.hide_relations.length > 0;
  const hidden = `relation NOT IN (${listed(graph.hide_relations)})`;
  const among = `source IN (${listed(codes)}) AND target IN (${listed(codes)}) AND source <> target`;
  const declared = `SELECT DISTINCT source, target FROM 'graph.edges.parquet' WHERE ${among}${hides ? ` AND ${hidden}` : ""}`;
  if (!cites) return { files: ["graph.edges.parquet"], sql: declared };
  const besides = hides ? ` AND (source, target) NOT IN (SELECT (source, target) FROM 'graph.edges.parquet' WHERE NOT (${hidden}))` : "";
  return {
    files: ["graph.edges.parquet", "graph.cites.parquet"],
    sql: `${declared} UNION SELECT source, target FROM 'graph.cites.parquet' WHERE ${among}${besides}`,
  };
}

/** The titles of those of `codes` that are documents. */
export const titlesQuery = (codes) => ({
  files: ["graph.nodes.parquet"], sql: `SELECT code, title FROM 'graph.nodes.parquet' WHERE code IN (${listed(codes)})`,
});

/** The column holding all of a field's values, where a binding's holds the first (mantle/neighbourhood.py). */
const shapeColumn = (field) => `shape.${field}`;

/** The column holding a `hover_by` format filled in; null when it is a field, or there is no hover. */
const hoverColumn = ({ hover_by: by }) => (by?.includes("{") ? `hover.${by}` : null);

/** What the bindings read of each of `codes`; null when the page has it already. */
export function marksQuery(codes, graph) {
  const fields = new Set([graph.label_by, hoverColumn(graph) ?? graph.hover_by, graph.color_by, graph.size_by]
    .filter((f) => f && f !== "code" && f !== "title"));
  if (!fields.size && !graph.shape_by.length) return null;
  const columns = [...new Set(["code", "scheme", ...fields, ...graph.shape_by.map(shapeColumn)])].map(name).join(", ");
  return { files: ["graph.marks.parquet"], sql: `SELECT ${columns} FROM 'graph.marks.parquet' WHERE code IN (${listed(codes)})` };
}

/** The documents the page's `links` name, once each: Map of code to title. */
export function neighbours(code, links, graph) {
  const out = new Map();
  for (const l of links) {
    if (l.other !== code && !graph.hide_relations.includes(l.relation) && !out.has(l.other)) out.set(l.other, l.other_title);
  }
  return out;
}

/** What a click on `code` can still add: those it is linked to that aren't `shown`, the best connected first. */
export function toAdd(titles, shown, edges) {
  const there = new Set(shown);
  const candidates = [...titles.keys()].filter((c) => !there.has(c));
  const wanted = new Set(candidates);
  return choose([...candidates, ...shown], edges, Infinity).filter((c) => wanted.has(c));
}

/** The `most` neighbours with the most links among the rest; ties keep the page's order. */
export function choose(codes, edges, most) {
  const among = new Map(codes.map((c) => [c, new Set()]));
  for (const { source, target } of edges) {
    if (!among.has(source) || !among.has(target)) continue;
    among.get(source).add(target);
    among.get(target).add(source);
  }
  return [...codes].sort((a, b) => among.get(b).size - among.get(a).size).slice(0, most);
}

const cut = (value, length) => (value.length > length ? `${value.slice(0, length - 1).trimEnd()}…` : value);

/**
 * What `controls` can name: the viewer setting each slider moves. `node_size`, `edge_width` and `edge_opacity`
 * multiply what each node or link has, so they start at 1; `edge_curvature` is added to a straight link's 0.
 * `max_nodes` runs from the fewest a graph is drawn with to all there are to show.
 */
export const CONTROLS = {
  max_nodes: { sets: "nodeLimit", label: "Documents shown", step: 1 },
  label_length: { sets: "labelLength", label: "Label length", min: 4, max: 60, step: 1 },
  node_size: { sets: "nodeScale", label: "Node size", min: 0.4, max: 3, step: 0.1, value: 1, unit: "×" },
  edge_width: { sets: "edgeWidthScale", label: "Link width", min: 0.4, max: 5, step: 0.1, value: 1, unit: "×" },
  edge_opacity: { sets: "edgeOpacityScale", label: "Link opacity", min: 0, max: 2, step: 0.1, value: 1, unit: "×" },
  edge_curvature: { sets: "edgeCurvature", label: "Link curvature", min: 0, max: 0.6, step: 0.05, value: 0 },
};

/** How many of the `linked` documents a graph opens with: the site's cutoff, where 0 is none. */
export const opening = (graph, linked) => (graph.max_nodes ? Math.min(linked, graph.max_nodes) : linked);

/** Whether a reader can move the graph's cutoff: the site lets them, and it leaves out some of the `linked` documents, or there is none and some could be. */
export const movable = (graph, linked) => graph.controls.includes("max_nodes") && linked > (graph.max_nodes || graph.min_nodes);

/** How many of the `linked` documents the page sends to the graph, which may show fewer. */
export const sent = (graph, linked) => (movable(graph, linked) ? linked : opening(graph, linked));

/** What a graph calls `field` and its values: the graph's `legend` first, then the record (`names`, the manifest's). */
function calledIn(graph, names, field) {
  const own = graph.legend ?? { labels: {}, names: {} };
  return { label: own.labels[field] ?? names[field]?.label ?? field, names: { ...names[field]?.names, ...own.names[field] } };
}

/** Whether the graph lists what it shows of `field`. */
const lists = (graph, field) => graph.legend !== null && (graph.legend.fields?.includes(field) ?? true);

/**
 * What a node's colour stands for, as the viewer's key lists it: an entry per value, with the nodes it is about.
 * The viewer lists those with a node in sight, and makes one of the entries that share a colour.
 */
function colorKeyOf(graph, codes, own, colorAt, by, names) {
  const field = graph.color_by;
  if (!field || !lists(graph, field)) return null;
  const called = calledIn(graph, names, field);
  const said = new Map();
  for (const c of codes) {
    const value = by.get(c)?.[field];
    const color = colorAt(c);
    const name = value === null || value === undefined || value === "" ? `No ${called.label.toLowerCase()}` : called.names[value] ?? String(value);
    const entry = said.get(`${color} ${name}`) ?? { color, label: name, nodes: [] };
    entry.nodes.push(c);
    said.set(`${color} ${name}`, entry);
  }
  const entries = [...said.values()].sort((a, b) => a.label.localeCompare(b.label));
  return { label: called.label, entries: [...(graph.legend.self ? [{ color: own, label: graph.legend.self }] : []), ...entries] };
}

/** The menu the site asks for, as the viewer takes it: the fields to shape by, then the sliders. */
function controlsOf(graph, names, linked) {
  const shape = {
    key: "shape_by", label: "Shape by", sets: "shapeBy", value: null,
    options: graph.shape_by.map((f) => ({ value: f, ...calledIn(graph, names, f), ...(lists(graph, f) ? {} : { key: false }) })),
  };
  return [...(graph.shape_by.length ? [shape] : []), ...graph.controls.filter((key) => key !== "max_nodes" || movable(graph, linked)).map((key) => {
    const control = { key, ...CONTROLS[key] };
    if (key === "max_nodes") return { ...control, value: opening(graph, linked), min: graph.min_nodes, max: sent(graph, linked) };
    if (key !== "label_length") return control;
    const value = graph.label_length;
    return { ...control, value, min: Math.min(control.min, value), max: Math.max(control.max, value) };
  })];
}

/** Whether the graph of a document with so many `linked` has an Options menu. */
export const hasMenu = (graph, linked) => graph.shape_by.length > 0 || graph.controls.some((key) => key !== "max_nodes" || movable(graph, linked));

/** Whether a graph is more than a picture: a menu to use, or a key to read. */
export const hasParts = (graph, linked) => hasMenu(graph, linked) || graph.tools.length > 0 || Boolean(graph.color_by && lists(graph, graph.color_by));

/** All that `mark` holds in each field the graph can be shaped by. A list read by DuckDB is iterable and not an array. */
function valuesOf(mark, graph) {
  return Object.fromEntries(graph.shape_by.map((f) => [f, [...(mark?.[shapeColumn(f)] ?? [])]]));
}

/** A colour for `mark` by its `color_by` field: the graph's for that value, else its pill's (ADR-016), else the palette's, else null. */
export function colorOf(mark, graph, views) {
  const value = mark?.[graph.color_by];
  if (!graph.color_by || value === null || value === undefined) return null;
  const own = graph.colors[value] ?? pillOf(views.find((v) => v.scheme === mark.scheme), graph.color_by, value)?.color;
  return own ?? (graph.palette ? graph.palette[fnv1a(String(value)) % graph.palette.length] : null);
}

/** Each code's radius. Area follows the value, from none to the largest of `among`; a node with no number is the smallest. */
export function sizesOf(codes, marks, graph, among = codes) {
  const [least, most] = graph.sizes;
  if (!graph.size_by) return new Map(codes.map((c) => [c, least + 1]));
  const value = (c) => {
    const v = marks.get(c)?.[graph.size_by];
    return v === null || v === undefined || v === "" ? 0 : Math.max(0, Number(v) || 0);
  };
  const top = Math.max(...among.map(value));
  return new Map(codes.map((c) => [c, top ? least + (most - least) * Math.sqrt(Math.min(1, value(c) / top)) : least]));
}

/** The one link of each pair in `edges` that joins two of `shown`. */
function pairsOf(edges, shown) {
  const pairs = new Map();
  for (const { source, target } of edges) {
    if (shown.has(source) && shown.has(target)) pairs.set([source, target].sort().join(" "), { source, target });
  }
  return [...pairs.values()];
}

/** What resting on a node shows: nothing, a format's text (none when it came out empty), or a field's value. */
function hoverOf(c, { graph, by, read }) {
  if (!graph.hover_by) return {};
  const column = hoverColumn(graph);
  const text = column ? by.get(c)?.[column] : read(c, graph.hover_by);
  return text ? { title: text } : {};
}

/** How a node looks: `read` gives a code's value of a field, or the code where it has none. */
function nodeOf(c, look) {
  const { graph, by, read, sizes, colorAt, page } = look;
  return {
    id: c, label: cut(read(c, graph.label_by), graph.label_length), ...hoverOf(c, look),
    ...(graph.shape_by.length ? { values: valuesOf(by.get(c), graph) } : {}),
    ...(graph.controls.includes("label_length") ? { fullLabel: read(c, graph.label_by) } : {}),
    size: sizes.get(c), color: colorAt(c),
    url: new URL(`#/doc/${encodeURIComponent(c)}`, page).href,
  };
}

const reader = (titles, by) => (c, field) => {
  const value = field === "code" ? c : field === "title" ? titles.get(c) : by.get(c)?.[field];
  return value === null || value === undefined || value === "" ? c : String(value);
};

const edgeOf = ({ source, target }, code, colors) => ({
  source, target, curvature: 0, directed: false, size: 1,
  color: source === code || target === code ? `${colors.muted}88` : colors.rule,
});

/**
 * What a click on `code` adds to a graph that has `known`, as the viewer takes it: of `candidates`, in the order `toAdd`
 * gives, as many as `limit` or the site's cutoff lets one click bring. `marks` covers them and `sized`, the documents the graph
 * opened with, which the sizes are relative to.
 */
export function expansion({ code, candidates, titles, known, sized, edges, marks = [], limit = 0, graph, views, colors, page, names = {} }) {
  const codes = candidates.slice(0, limit || graph.max_nodes || candidates.length);
  const by = new Map(marks.map((m) => [m.code, m]));
  const colorAt = (c) => colorOf(by.get(c), graph, views) ?? colors.link;
  const look = { graph, by, read: reader(titles, by), sizes: sizesOf(codes, by, graph, sized), colorAt, page };
  // A document can be linked by a mention, which is no edge of the record's: what a click adds is joined to it regardless.
  const all = [...codes.map((c) => ({ source: code, target: c })), ...edges];
  const fresh = new Set(codes);
  return {
    nodes: codes.map((c) => nodeOf(c, look)),
    edges: pairsOf(all, new Set([...known, ...codes])).filter((e) => fresh.has(e.source) || fresh.has(e.target)).map((e) => edgeOf(e, code, colors)),
    colorKey: colorKeyOf({ ...graph, legend: graph.legend && { ...graph.legend, self: false } }, codes, null, colorAt, by, names)?.entries ?? [],
    remaining: candidates.length - codes.length,
  };
}

/**
 * What the viewer draws. `titles` is `neighbours`', `edges` and `marks` the queries'
 * rows, `colors` the page's (`{ink, muted, rule, paper, accent, link}`), `page` its address, `names` what the
 * record calls the fields shown by colour or shape, and their values.
 * The nodes have no places: the viewer arranges them, the one with the most links, which is the document, in the middle.
 * With no `code` they are what a text cites, none of them the page's own.
 */
export function neighbourhood({ code, title, titles, edges, marks = [], graph, views, colors, page, names = {} }) {
  const linked = titles.size;
  // In the order the cutoff takes them, which is the order the viewer goes by when a reader moves it.
  const others = choose([...titles.keys()], edges, sent(graph, linked));
  const codes = code ? [code, ...others] : others;
  const by = new Map(marks.map((m) => [m.code, m]));
  // The document itself keeps the page's accent whatever the binding, or it couldn't be told from the rest.
  const colorAt = (c) => (c === code ? colors.accent : colorOf(by.get(c), graph, views) ?? colors.link);
  const keyed = code ? graph : { ...graph, legend: graph.legend && { ...graph.legend, self: false } };
  const colorKey = colorKeyOf(keyed, others, colors.accent, colorAt, by, names);
  const look = { graph, by, read: reader(new Map([...titles, [code, title]]), by), sizes: sizesOf(codes, by, graph), colorAt, page };
  return {
    title: code ?? title, bare: true, wheel: graph.wheel, navigateOnClick: true, background: colors.paper, labelColor: colors.ink,
    ...(graph.tools.length ? { tools: graph.tools } : {}),
    ...(hasMenu(graph, linked) ? { controls: controlsOf(graph, names, linked) } : {}),
    ...(colorKey ? { colorKey } : {}),
    nodes: codes.map((c) => {
      const node = nodeOf(c, look);
      if (c !== code) return node;
      const { url, ...self } = node; // a click on the document has nowhere to go
      return { ...self, pinned: true, size: Math.max(9, self.size) };
    }),
    edges: pairsOf(edges, new Set(codes)).map((e) => edgeOf(e, code, colors)),
  };
}
