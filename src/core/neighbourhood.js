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

/** The links among `codes`, each pair once whatever it is linked by. */
export function amongQuery(codes, graph) {
  const hidden = graph.hide_relations.length ? ` AND relation NOT IN (${listed(graph.hide_relations)})` : "";
  return {
    files: ["graph.edges.parquet"],
    sql: "SELECT DISTINCT source, target FROM 'graph.edges.parquet'"
      + ` WHERE source IN (${listed(codes)}) AND target IN (${listed(codes)}) AND source <> target${hidden}`,
  };
}

/** The column holding all of a field's values, where a binding's holds the first (mantle/neighbourhood.py). */
const shapeColumn = (field) => `shape.${field}`;

/** What the bindings read of each of `codes`; null when the page has it already. */
export function marksQuery(codes, graph) {
  const fields = new Set([graph.label_by, graph.hover_by, graph.color_by, graph.size_by]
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
 */
export const CONTROLS = {
  label_length: { sets: "labelLength", label: "Label length", min: 4, max: 60, step: 1 },
  node_size: { sets: "nodeScale", label: "Node size", min: 0.4, max: 3, step: 0.1, value: 1, unit: "×" },
  edge_width: { sets: "edgeWidthScale", label: "Link width", min: 0.4, max: 5, step: 0.1, value: 1, unit: "×" },
  edge_opacity: { sets: "edgeOpacityScale", label: "Link opacity", min: 0, max: 2, step: 0.1, value: 1, unit: "×" },
  edge_curvature: { sets: "edgeCurvature", label: "Link curvature", min: 0, max: 0.6, step: 0.05, value: 0 },
};

/** The menu the site asks for, as the viewer takes it: the fields to shape by, then the sliders. */
function controlsOf(graph, shapes) {
  const shape = {
    key: "shape_by", label: "Shape by", sets: "shapeBy", value: null,
    options: graph.shape_by.map((f) => ({ value: f, label: shapes[f]?.label ?? f, names: shapes[f]?.names ?? {} })),
  };
  return [...(graph.shape_by.length ? [shape] : []), ...graph.controls.map((key) => {
    const control = { key, ...CONTROLS[key] };
    if (key !== "label_length") return control;
    const value = graph.label_length;
    return { ...control, value, min: Math.min(control.min, value), max: Math.max(control.max, value) };
  })];
}

/** Whether a graph has an Options menu. */
export const hasMenu = (graph) => graph.controls.length > 0 || graph.shape_by.length > 0;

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

/** Each code's radius. Area follows the value, from none to the largest shown; a node with no number is the smallest. */
export function sizesOf(codes, marks, graph) {
  const [least, most] = graph.sizes;
  if (!graph.size_by) return new Map(codes.map((c) => [c, least + 1]));
  const value = (c) => {
    const v = marks.get(c)?.[graph.size_by];
    return v === null || v === undefined || v === "" ? 0 : Math.max(0, Number(v) || 0);
  };
  const top = Math.max(...codes.map(value));
  return new Map(codes.map((c) => [c, top ? least + (most - least) * Math.sqrt(value(c) / top) : least]));
}

/**
 * What the viewer draws. `titles` is `neighbours`' and the document's own, `edges` and `marks` the queries'
 * rows, `colors` the page's (`{ink, muted, rule, paper, accent, link}`), `page` its address, `shapes` what the
 * record calls the fields a reader can shape by and their values.
 * The nodes have no places: the viewer arranges them, the one with the most links, which is the document, in the middle.
 */
export function neighbourhood({ code, title, titles, edges, marks = [], graph, views, colors, page, shapes = {} }) {
  const codes = [code, ...choose([...titles.keys()], edges, graph.max_nodes)];
  const shown = new Set(codes);
  const pairs = new Map();
  for (const { source, target } of edges) {
    if (shown.has(source) && shown.has(target)) pairs.set([source, target].sort().join(" "), { source, target });
  }
  const kept = [...pairs.values()];
  const by = new Map(marks.map((m) => [m.code, m]));
  const read = (c, field) => {
    const value = field === "code" ? c : field === "title" ? (c === code ? title : titles.get(c)) : by.get(c)?.[field];
    return value === null || value === undefined || value === "" ? c : String(value);
  };
  const relabels = graph.controls.includes("label_length");
  const sizes = sizesOf(codes, by, graph);
  return {
    title: code, bare: true, navigateOnClick: true, background: colors.paper, labelColor: colors.ink,
    ...(hasMenu(graph) ? { controls: controlsOf(graph, shapes) } : {}),
    nodes: codes.map((c) => ({
      id: c, label: cut(read(c, graph.label_by), graph.label_length), title: read(c, graph.hover_by),
      ...(graph.shape_by.length ? { values: valuesOf(by.get(c), graph) } : {}),
      ...(relabels ? { fullLabel: read(c, graph.label_by) } : {}),
      // The document itself keeps the page's accent whatever the binding, or it couldn't be told from the rest.
      size: c === code ? Math.max(9, sizes.get(c)) : sizes.get(c),
      color: c === code ? colors.accent : colorOf(by.get(c), graph, views) ?? colors.link,
      ...(c === code ? {} : { url: new URL(`#/doc/${encodeURIComponent(c)}`, page).href }),
    })),
    edges: kept.map(({ source, target }) => ({
      source, target, curvature: 0, directed: false, size: 1,
      color: source === code || target === code ? `${colors.muted}88` : colors.rule,
    })),
  };
}
