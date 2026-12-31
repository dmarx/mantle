// src/document-graph.js
// The graph on a document's page (ADR-029): the document among what it is
// linked to, drawn by strata-g's viewer from the data core/neighbourhood.js
// makes. The page never waits for it. The viewer is a file of its own,
// loaded with the first graph drawn, under the name scripts/build.mjs gives it.
import { linksQuery } from "./core/view.js";
import { amongQuery, expansion, hasParts, marksQuery, movable, neighbourhood, neighbours, opening, toAdd } from "./core/neighbourhood.js";
import { once } from "./core/once.js";
import { el } from "./dom.js";

const viewer = once(() => import(new URL(__GRAPH_VIEWER__, location.href).href));
const COLORS = ["paper", "ink", "muted", "rule", "accent", "link"];

/** The section holding the graph of `doc`, or null when its scheme has none or too little is linked to it. */
export function documentGraph(db, doc, links, manifest) {
  const graph = manifest.docGraph?.schemes[doc.scheme];
  if (!graph) return null;
  const titles = neighbours(doc.code, links, graph);
  if (titles.size < graph.min_nodes) return null;
  const section = el("section", { class: "graph" });
  const drawing = el("strata-g-graph", {
    // An image's contents are hidden from a screen reader, and a menu or a key must not be.
    role: hasParts(graph, titles.size) ? "group" : "img", style: `height: auto; --strata-graph-height: ${graph.height}px`, "aria-label": `${doc.code} and the documents linked to it; the lists below name them`,
  });
  section.append(drawing);
  const shown = opening(graph, titles.size);
  if (shown < titles.size || movable(graph, titles.size)) {
    const caption = el("p", { class: "none" });
    const say = () => {
      const n = drawing.graph?.settings().nodeLimit ?? shown;
      const more = (drawing.graph?.shown().length ?? 0) - 1 - n;
      caption.textContent = (n < titles.size ? `The ${n} best connected of ${titles.size} linked documents` : `All ${titles.size} linked documents`)
        + (more > 0 ? `, and ${more} more added` : more < 0 ? `, less ${-more} removed` : "");
    };
    say();
    // The viewer tells of a setting before it draws by it.
    for (const change of ["strata-g-setting", "strata-g-tool", "strata-g-ready"]) drawing.addEventListener(change, () => queueMicrotask(say));
    section.append(caption);
  }
  const codes = [doc.code, ...titles.keys()];
  const marks = marksQuery(codes, graph);
  Promise.all([db.rows(amongQuery(codes, graph)), marks ? db.rows(marks) : [], viewer()]).then(([edges, rows]) => {
    const palette = () => {
      const css = getComputedStyle(document.documentElement);
      return Object.fromEntries(COLORS.map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
    };
    const shared = { graph, views: manifest.views, page: location.href, names: manifest.docGraph.names };
    if (graph.tools.length) {
      const opened = [doc.code, ...titles.keys()];
      const called = new Map([...titles, [doc.code, doc.title]]);
      // What the viewer asks of its page when a tool expands a node (strata-g's viewer, `element.neighbors`).
      drawing.neighbors = async (code, { shown: there, known, limit }) => {
        const found = neighbours(code, await db.rows(linksQuery(code, manifest)), graph);
        for (const [c, t] of found) called.set(c, t);
        const missing = [...found.keys()].filter((c) => !there.includes(c));
        if (!missing.length) return { nodes: [], edges: [], remaining: 0 };
        const reached = [...new Set([...known, ...missing])];
        const query = marksQuery([...new Set([...missing, ...opened])], graph);
        const [among, looks] = await Promise.all([db.rows(amongQuery(reached, graph)), query ? db.rows(query) : []]);
        return expansion({ ...shared, code, limit, candidates: toAdd(found, there, among), titles: called, known, sized: opened, edges: among, marks: looks, colors: palette() });
      };
    }
    let owed = []; // the clicks of a tool a redraw has yet to make again
    const draw = async () => {
      const adjusted = drawing.graph?.settings() ?? {}; // what the reader's sliders are at, kept through a redraw
      const tool = drawing.graph?.tool();
      owed = [...(drawing.graph?.clicks() ?? []), ...owed];
      drawing.setAttribute("data-graph", JSON.stringify(neighbourhood({
        code: doc.code, title: doc.title, titles, edges, marks: rows, colors: palette(), ...shared,
      })));
      if (drawing.isConnected) drawing.connectedCallback(); // its first data may arrive after it joined the page
      for (const [setting, value] of Object.entries(adjusted)) drawing.graph?.set(setting, value);
      if (tool) drawing.graph?.use(tool);
      const mine = drawing.graph;
      while (owed.length && drawing.graph === mine) {
        await mine.click(owed[0]);
        if (drawing.graph === mine) owed.shift();
      }
    };
    draw();
    // The colours are the page's, so they follow it between light and dark while it is shown.
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const redraw = () => (drawing.isConnected ? draw() : dark.removeEventListener("change", redraw));
    dark.addEventListener("change", redraw);
  }).catch((error) => {
    // The lists beside it say what it would have shown, so the page goes on without it.
    console.warn(`the graph of ${doc.code} was not drawn: ${error?.message ?? error}`);
    section.remove();
  });
  return section;
}
