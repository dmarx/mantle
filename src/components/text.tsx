// src/components/text.tsx
// Text as the record writes it, and the link to a document that its codes become.
import type { ReactNode } from "react";
import { useSurface } from "./page.ts";
import type { EntryLinkProps, MarkdownProps } from "./types.ts";

function written(children: ReactNode): string {
  return [children].flat(Infinity as 1).map((c) => {
    if (c === null || c === undefined || typeof c === "boolean") return "";
    if (typeof c === "object") throw new Error("<Markdown> takes text, and was given an element: put the element beside it, or write it as markdown");
    return String(c);
  }).join("");
}

/** Text in markdown, through the page's own pipeline: `inline` for a title or a phrase. Bare codes become links. */
export function Markdown({ children, inline = false }: MarkdownProps) {
  const { Text } = useSurface();
  return <Text inline={inline}>{written(children)}</Text>;
}

/** A link to a document, by its code; `children` say something other than the code. */
export function EntryLink({ code, children, ...rest }: EntryLinkProps) {
  const href = useSurface().doc(code);
  if (!href) return <>{children ?? code}</>; // the build's page text leaves a code bare, for its reader to link
  return <a href={href} data-doc={code} {...rest}>{children ?? code}</a>;
}
