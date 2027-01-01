// src/components/page.js
// What the components of "mantle" read from: the surface a template is shown on, and the page it is (src/site-page.jsx).
import { createContext, useContext } from "react";

export const Surface = createContext(null);

export function useSurface() {
  const surface = useContext(Surface);
  if (!surface) throw new Error("a mantle component was rendered outside a page's template");
  return surface;
}

/** What a page every site has is given to show, if it is one of `names`; `hook` is what asked. */
export function usePage(names, hook) {
  const { page } = useSurface();
  if (!names.includes(page?.name)) throw new Error(`${hook}() is for the ${names.join(" or ")} page's template`);
  return page.given;
}
