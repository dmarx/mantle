// src/template-html.jsx
// A template as HTML text, for the build (scripts/templates.mjs).
import { renderToStaticMarkup } from "react-dom/server";
import { Image, Link, Surface } from "./components/index.jsx";

export const toHtml = (Template, surface) =>
  renderToStaticMarkup(<Surface value={surface}><Template components={{ a: Link, img: Image }} /></Surface>);
