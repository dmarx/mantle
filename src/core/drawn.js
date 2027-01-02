// src/core/drawn.js
// Something mantle draws for a template to place: a prop that is a node, `{body}` (ADR-tmpzvrb2). The page's own code
// fills it, and it becomes a React element where the template is rendered (src/drawn-nodes.jsx), so that the
// code that draws needs no React, and the template's bundle has no second copy of that code.

// Marked by a symbol, not a class: the page and the templates are two bundles, each with its own copy of this file.
const DRAWN = Symbol.for("mantle.drawn");
export const isDrawn = (value) => value?.[DRAWN] === true;

/** `fill(node, remove)` draws into an `as` element with `props` once it is placed; `remove` takes it off the page. */
export const draw = (fill, as = "span", props = {}) => ({ [DRAWN]: true, fill, as, props });

/** The same from nodes: `nodes()` gives new ones each time it is asked. */
export const drawn = (nodes, as, props) => draw((node) => node.append(...[nodes()].flat()), as, props);
