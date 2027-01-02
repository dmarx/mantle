// src/drawn-nodes.jsx
// What mantle draws (src/core/drawn.js) as React elements, for a template to place.
import { useLayoutEffect, useRef, useState } from "react";
import { isDrawn } from "./core/drawn.js";

function Filled({ of: { fill, as: As, props } }) {
  const node = useRef(null);
  const [gone, setGone] = useState(false);
  useLayoutEffect(() => { node.current.replaceChildren(); fill(node.current, () => setGone(true)); }, [fill]);
  return gone ? null : <As ref={node} {...props} />;
}

/** `value` with each thing drawn in it, however deep, as an element. */
export function placed(value) {
  if (isDrawn(value)) return <Filled of={value} />;
  if (Array.isArray(value)) return value.map(placed);
  if (value && Object.getPrototypeOf(value) === Object.prototype) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, placed(v)]));
  return value;
}
