// src/template-html.jsx
// A template as HTML text, for the build (scripts/templates.mjs).
import { renderToStaticMarkup } from "react-dom/server";
import { Surface } from "./components/index.jsx";

export const toHtml = (Template, surface) =>
  renderToStaticMarkup(<Surface value={surface}><Template term={surface.term} /></Surface>);
