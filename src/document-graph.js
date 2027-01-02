// src/document-graph.js
// The graph on a page (ADR-029): a document among what it is linked to, or
// what a chapter or a composition cites, drawn by strata-g's viewer from the data core/neighbourhood.js
// makes. The page never waits for it. The viewer is a file of its own,
// loaded with the first graph drawn, under the name scripts/build.mjs gives it.
import { linksQuery } from "./core/view.js";
import { amongQuery, expansion, hasParts, marksQuery, movable, neighbourhood, neighbours, opening, titlesQuery, toAdd } from "./core/neighbourhood.js";
import { once } from "./core/once.js";
import { el } from "./dom.js";

const viewer = once(() => import(new URL(__GRAPH_VIEWER__, location.href).href));
const COLORS = ["paper", "ink", "muted", "rule", "accent", "link"];

/** What `doc` is linked to, as its graph draws it: null when its scheme has none or too little is linked to it. */
export function linkedTo(doc, links, manifest) {
  const graph = manifest.docGraph?.schemes[doc.scheme];
  if (!graph) return null;
  const titles = neighbours(doc.code, links, graph);
  return titles.size < graph.min_nodes ? null : { graph, titles };
}

/** Fills `section` with the graph of `doc` and what it is `linked` to; `gone` is called if it can't be drawn. */
export const documentGraph = (section, db, doc, linked, manifest, gone) =>
  graphOf(section, db, { code: doc.code, title: doc.title, ...linked, manifest, gone });

/**
 * `article` beside the graph of the documents `article` links, or on its own where `graph` is none or it links too few.
 * The text is shown without waiting: the engine (`start`) and the graph come after it.
 */
export function besideCited(start, article, graph, manifest) {
  const draw = citedGraph(start, article, graph, manifest);
  if (!draw) return article;
  const grid = el("div", { class: "doc" });
  const aside = el("aside");
  const section = el("section", { class: "graph" });
  aside.append(section);
  grid.append(article, aside);
  draw(section, () => aside.remove());
  return grid;
}

/** Draws the graph of the documents `article` cites, into (section, gone); null when it cites too few. */
export function citedGraph(start, article, graph, manifest) {
  const codes = graph ? [...new Set([...article.querySelectorAll("a[data-doc]")].map((a) => a.dataset.doc))] : [];
  if (!graph || codes.length < graph.min_nodes) return null;
  const drawn = async (section, gone) => {
    const { db } = await start();
    const found = new Map((await db.rows(titlesQuery(codes))).map((r) => [r.code, r.title]));
    const titles = new Map(codes.filter((c) => found.has(c)).map((c) => [c, found.get(c)])); // in the text's order
    if (titles.size < graph.min_nodes) gone(); // it links codes that name no document
    else graphOf(section, db, { code: null, title: "What this page cites", titles, graph, manifest, gone });
  };
  return (section, gone) => drawn(section, gone).catch((error) => {
    console.warn(`the graph of what this page cites was not drawn: ${error?.message ?? error}`);
    gone();
  });
}

/** Fills `section` with the graph of `titles`, around the document `code` when there is one; returns `section`. */
function graphOf(section, db, { code, title, titles, graph, manifest, gone = () => section.remove() }) {
  const own = code ? 1 : 0; // the document itself is drawn and not counted
  const kind = code ? "linked" : "cited";
  const drawing = el("strata-g-graph", {
    // An image's contents are hidden from a screen reader, and a menu or a key must not be.
    role: hasParts(graph, titles.size) ? "group" : "img", style: `height: auto; --strata-graph-height: ${graph.height}px`, "aria-label": code ? `${code} and the documents linked to it; the lists below name them` : "The documents this page cites and the links among them; its text names them",
  });
  section.append(drawing);
  const shown = opening(graph, titles.size);
  if (shown < titles.size || movable(graph, titles.size)) {
    const caption = el("p", { class: "none" });
    const say = () => {
      const n = drawing.graph?.settings().nodeLimit ?? shown;
      const more = drawing.graph ? drawing.graph.shown().length - own - n : 0;
      caption.textContent = (n < titles.size ? `The ${n} best connected of ${titles.size} ${kind} documents` : `All ${titles.size} ${kind} documents`)
        + (more > 0 ? `, and ${more} more added` : more < 0 ? `, less ${-more} removed` : "");
    };
    say();
    // The viewer tells of a setting before it draws by it.
    for (const change of ["strata-g-setting", "strata-g-tool", "strata-g-ready"]) drawing.addEventListener(change, () => queueMicrotask(say));
    section.append(caption);
  }
  const codes = [...(code ? [code] : []), ...titles.keys()];
  const among = (some) => amongQuery(some, graph, !code);
  const marks = marksQuery(codes, graph);
  Promise.all([db.rows(among(codes)), marks ? db.rows(marks) : [], viewer()]).then(([edges, rows]) => {
    const palette = () => {
      const css = getComputedStyle(document.documentElement);
      return Object.fromEntries(COLORS.map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
    };
    const shared = { graph, views: manifest.views, page: location.href, names: manifest.docGraph.names };
    if (graph.tools.length) {
      const called = new Map([...titles, ...(code ? [[code, title]] : [])]);
      // What the viewer asks of its page when a tool expands a node (strata-g's viewer, `element.neighbors`).
      drawing.neighbors = async (clicked, { shown: there, known, limit }) => {
        const found = neighbours(clicked, await db.rows(linksQuery(clicked, manifest)), graph);
        for (const [c, t] of found) called.set(c, t);
        const missing = [...found.keys()].filter((c) => !there.includes(c));
        if (!missing.length) return { nodes: [], edges: [], remaining: 0 };
        const reached = [...new Set([...known, ...missing])];
        const query = marksQuery([...new Set([...missing, ...codes])], graph);
        const [joined, looks] = await Promise.all([db.rows(among(reached)), query ? db.rows(query) : []]);
        return expansion({ ...shared, code: clicked, limit, candidates: toAdd(found, there, joined), titles: called, known, sized: codes, edges: joined, marks: looks, colors: palette() });
      };
    }
    let owed = []; // the clicks of a tool a redraw has yet to make again
    const draw = async () => {
      const adjusted = drawing.graph?.settings() ?? {}; // what the reader's sliders are at, kept through a redraw
      const tool = drawing.graph?.tool();
      owed = [...(drawing.graph?.clicks() ?? []), ...owed];
      drawing.setAttribute("data-graph", JSON.stringify(neighbourhood({
        code, title, titles, edges, marks: rows, colors: palette(), ...shared,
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
    console.warn(`the graph of ${code ?? "what this page cites"} was not drawn: ${error?.message ?? error}`);
    gone();
  });
  return section;
}
