// src/document-graph.js
// The graph on a document's page (ADR-029): the document among what it is
// linked to, drawn by strata-g's viewer from the data core/neighbourhood.js
// makes. The page never waits for it. The viewer is a file of its own,
// loaded with the first graph drawn.
import { amongQuery, hasParts, marksQuery, movable, neighbourhood, neighbours, opening } from "./core/neighbourhood.js";
import { once } from "./core/once.js";
import { el } from "./dom.js";

const viewer = once(() => import(new URL("strata-g-graph.js", location.href).href));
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
    const say = (n) => (n < titles.size ? `The ${n} best connected of ${titles.size} linked documents` : `All ${titles.size} linked documents`);
    const caption = el("p", { class: "none" }, say(shown));
    drawing.addEventListener("strata-g-setting", ({ detail }) => {
      if (detail.name === "nodeLimit") caption.textContent = say(detail.value);
    });
    section.append(caption);
  }
  const codes = [doc.code, ...titles.keys()];
  const marks = marksQuery(codes, graph);
  Promise.all([db.rows(amongQuery(codes, graph)), marks ? db.rows(marks) : [], viewer()]).then(([edges, rows]) => {
    const draw = () => {
      const adjusted = drawing.graph?.settings() ?? {}; // what the reader's sliders are at, kept through a redraw
      const css = getComputedStyle(document.documentElement);
      const colors = Object.fromEntries(COLORS.map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
      drawing.setAttribute("data-graph", JSON.stringify(neighbourhood({
        code: doc.code, title: doc.title, titles, edges, marks: rows, graph, views: manifest.views, colors, page: location.href, names: manifest.docGraph.names,
      })));
      if (drawing.isConnected) drawing.connectedCallback(); // its first data may arrive after it joined the page
      for (const [setting, value] of Object.entries(adjusted)) drawing.graph?.set(setting, value);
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
