// src/template-html.jsx
// A template as HTML text, for the build (scripts/templates.mjs).
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { Image, Link } from "./components/index.tsx";
import { Surface } from "./components/page.ts";
import { HeaderPage } from "./header-page.jsx";

export const toHtml = (Template, surface) =>
  renderToStaticMarkup(<Surface value={surface}><Template components={{ a: Link, img: Image }} /></Surface>);

/** The header, as the browser can take it over. */
export const toHeader = (Template, site) => renderToString(<HeaderPage Template={Template} site={site} />);
