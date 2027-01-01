// src/react-root.jsx
// React in a node of the page, drawn by the time `show` returns, which throws what the drawing threw: the
// page swaps itself in whole, and writes a failure into itself (main.js), so neither can come later.
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";

export function reactRoot(node) {
  let drawing = false;
  let failed = null;
  const root = createRoot(node, { onUncaughtError: (error) => { if (drawing) failed = { error }; else reportError(error); } });
  return {
    show(element) {
      drawing = true;
      flushSync(() => root.render(element));
      drawing = false;
      if (failed) { root.unmount(); throw failed.error; }
    },
    leave: () => root.unmount(),
  };
}
