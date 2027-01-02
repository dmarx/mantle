// src/components/text.jsx
// Text as the record writes it, and the link to a document that its codes become.
import { useSurface } from "./page.js";

const written = (children) => [children].flat(Infinity).filter((c) => c !== null && c !== undefined && typeof c !== "boolean").join("");

/** Text in markdown, through the page's own pipeline: `inline` for a title or a phrase. Bare codes become links. */
export function Markdown({ children, inline = false }) {
  const { Text } = useSurface();
  return <Text inline={inline}>{written(children)}</Text>;
}

/** A link to a document, by its code; `children` say something other than the code. */
export function Doc({ code, children, ...rest }) {
  const href = useSurface().doc(code);
  if (!href) return children ?? code; // the build's page text leaves a code bare, for its reader to link
  return <a href={href} data-doc={code} {...rest}>{children ?? code}</a>;
}
