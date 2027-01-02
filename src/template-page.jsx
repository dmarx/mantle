// src/template-page.jsx
// The pages that are templates, in the browser: those views.yaml names (ADR-tmpy9oim), from the rows, passages
// and images the build found each reads, and those every site has (ADR-tmpu7xfp). Loaded with the first page that is
// one; scripts/templates.mjs names the templates, a file each.
import { Image, Link } from "./components/index.tsx";
import { Surface } from "./components/page.ts";
import { browserSurface, found } from "./browser-surface.jsx";
import { reactRoot } from "./react-root.jsx";
import { takeOver } from "./header-page.jsx";
import { sitePage } from "./site-page.jsx";
import { site, templates } from "mantle:templates";

/**
 * Show `template` in `node`, with its page's file as `data`; returns what takes it down again. The first render
 * is done when this returns, and throws what it threw. `node` is not in the page yet, so an effect that measures
 * should observe its size.
 */
export async function mount(node, { template, data, base, show }) {
  const { default: Template } = await found(templates, template, "template")();
  const surface = browserSurface(data, { base, show });
  const root = reactRoot(node);
  root.show(<Surface value={surface}><Template components={{ a: Link, img: Image }} /></Surface>);
  return root.leave;
}

/** One of the pages every site has, by name (site-page.jsx). */
export async function open(name, options) {
  const { default: Template } = await found(site, name, "template")();
  return sitePage(name, Template, options);
}

/** The header the build wrote in `node`, from here on React's (header-page.jsx). */
export async function header(node, options) {
  const { default: Template } = await found(site, "header", "template")();
  takeOver(node, { ...options, Template });
}
