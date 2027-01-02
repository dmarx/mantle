// src/components/page.ts
// What the components of "mantle" read from: the surface a template is shown on, and the page it is (src/site-page.jsx).
import { createContext, useContext } from "react";
import type { ComponentType } from "react";
import type { Row, Term } from "./types.ts";

/** src/browser-surface.jsx makes the browser's, and scripts/templates.mjs the build's. */
export interface SurfaceOf {
  term: Term | null;
  rows(query: string): Row[];
  composition(root: string): string;
  passage(code: string): { title: string; body: string };
  doc(code: string): string | null;
  href(target: string): { href: string };
  image(src: string): string;
  Text: ComponentType<{ children: string; inline?: boolean; linked?: boolean }>;
  /** The page every site has that this is, and what it is given (types.ts's `Given`). */
  page?: { name: string; given: any };
}
export const Surface = createContext<SurfaceOf | null>(null);

export function useSurface(): SurfaceOf {
  const surface = useContext(Surface);
  if (!surface) throw new Error("a mantle component was rendered outside a page's template");
  return surface;
}

/** What a page every site has is given to show, if it is one of `names`; `hook` is what asked. */
export function usePage(names: string[], hook: string): any {
  const { page } = useSurface();
  if (!names.includes(page?.name)) throw new Error(`${hook}() is for the ${names.join(" or ")} page's template`);
  return page.given;
}
