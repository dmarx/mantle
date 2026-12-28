// src/core/neighbourhood.js
// A document among what it is linked to, as its page draws it (ADR-029):
// which documents are in the graph, where each sits, and what each looks
// like. The drawing is strata-g's exported viewer, `<strata-g-graph>`; this
// makes the data it takes. `graph` is the settings views.yaml gives the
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

/** What the bindings read of each of `codes`; null when the page has it already. */
export function marksQuery(codes, graph) {
  const fields = new Set([graph.label_by, graph.hover_by, graph.color_by, graph.size_by]
    .filter((f) => f && f !== "code" && f !== "title"));
  if (!fields.size) return null;
  const columns = [...new Set(["code", "scheme", ...fields])].map(name).join(", ");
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

/**
 * Places for `codes` in a `width` by `height` box, the first in the middle. The same input
 * always gives the same places. Every pair pushes apart and links pull together; a last pass
 * separates labels, which are wider than they are tall. `wide` is each label's width.
 */
export function place(codes, edges, { width, height, wide = () => 76, tall = 34 }) {
  const n = codes.length;
  const at = new Map(codes.map((c, i) => [c, i]));
  const half = codes.map((c) => wide(c) / 2);
  const rx = half.map((h) => Math.max(1, width / 2 - h)), ry = Math.max(1, height / 2 - tall / 2);
  const p = codes.map((_, i) => {
    const turn = (2 * Math.PI * (i - 1)) / Math.max(1, n - 1) - Math.PI / 2;
    return i === 0 ? [0, 0] : [Math.cos(turn) * rx[i] * 0.8, Math.sin(turn) * ry * 0.8];
  });
  const pairs = edges.map((e) => [at.get(e.source), at.get(e.target)]);
  const ideal = Math.sqrt((width * height) / Math.max(4, n)) * 0.8;
  const stretch = Math.max(1, width / height);
  const steps = 200;
  for (let step = 0; step < steps; step += 1) {
    const move = p.map(() => [0, 0]);
    const nudge = (i, j, by) => {
      const [dx, dy] = apart(i, j);
      move[i][0] += dx * by; move[i][1] += dy * by;
      move[j][0] -= dx * by; move[j][1] -= dy * by;
    };
    const apart = (i, j) => [(p[i][0] - p[j][0]) / stretch, p[i][1] - p[j][1]];
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const [dx, dy] = apart(i, j);
        nudge(i, j, (ideal * ideal) / Math.max(1, dx * dx + dy * dy));
      }
    }
    for (const [i, j] of pairs) nudge(i, j, -Math.hypot(...apart(i, j)) / ideal);
    const heat = (height / 8) * (1 - step / steps);
    for (let i = 1; i < n; i += 1) {
      const far = Math.max(1e-6, Math.hypot(...move[i])), go = Math.min(far, heat) / far;
      p[i][0] = Math.max(-rx[i], Math.min(rx[i], p[i][0] + move[i][0] * go * stretch));
      p[i][1] = Math.max(-ry, Math.min(ry, p[i][1] + move[i][1] * go));
    }
  }
  for (let step = 0; step < 80; step += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const d = [p[j][0] - p[i][0], p[j][1] - p[i][1]];
        const need = [half[i] + half[j], tall];
        const over = [need[0] - Math.abs(d[0]), need[1] - Math.abs(d[1])];
        if (over[0] <= 0 || over[1] <= 0) continue;
        const axis = over[0] / need[0] < over[1] / need[1] ? 0 : 1;
        const by = (over[axis] / 2) * (d[axis] < 0 ? -1 : 1);
        if (i === 0) p[j][axis] += 2 * by; // the document itself stays in the middle
        else { p[i][axis] -= by; p[j][axis] += by; }
      }
    }
  }
  return new Map(codes.map((c, i) => [c, { x: p[i][0], y: p[i][1] }]));
}

const cut = (value, length) => (value.length > length ? `${value.slice(0, length - 1).trimEnd()}…` : value);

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
 * rows, `colors` the page's (`{ink, muted, rule, paper, accent, link}`), `page` its address, `box` its size.
 */
export function neighbourhood({ code, title, titles, edges, marks = [], graph, views, colors, page, box }) {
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
  const label = new Map(codes.map((c) => [c, cut(read(c, graph.label_by), graph.label_length)]));
  const places = place(codes, kept, { ...box, wide: (c) => label.get(c).length * 6.8 + 10 });
  const sizes = sizesOf(codes, by, graph);
  return {
    title: code, bare: true, navigateOnClick: true, background: colors.paper, labelColor: colors.ink,
    nodes: codes.map((c) => ({
      id: c, label: label.get(c), title: read(c, graph.hover_by), attrs: {}, ...places.get(c),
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
