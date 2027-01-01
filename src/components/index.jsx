// src/components/index.jsx
// What a page's template imports as "mantle" (ADR-tmpy9oim): the record's rows, passages, documents and
// text, as React components. A template is rendered in two places, the visitor's browser and the build
// that writes markdown files, so nothing here knows which: it asks the Surface it is rendered on.
//
// A surface is {term, rows(query), passage(code), href(target), doc(code), image(src), Text}:
// src/template-page.jsx is the browser's, scripts/templates.mjs the build's.
import { createContext, createElement, useContext } from "react";

export const Surface = createContext(null);

function useSurface() {
  const surface = useContext(Surface);
  if (!surface) throw new Error("a mantle component was rendered outside a page's template");
  return surface;
}

/** The rows of a query views.yaml names, run when the site was built. */
export const useRows = (query) => useSurface().rows(query);

/** The vocabulary term a page per term is laid out for: {value, label, blurb, vocabulary, code}; null on any other page. */
export const useTerm = () => useSurface().term;

// What a page every site has is given to show (src/site-page.jsx); templates/ says what each gives.
function usePage(name, hook) {
  const { page } = useSurface();
  if (page?.name !== name) throw new Error(`${hook}() is for the ${name} page's template`);
  return page.given;
}

/** The search shown, and how to ask another: templates/search.jsx lists it all. */
export const useSearch = () => usePage("search", "useSearch");

/** Everything the site lists: templates/browse.jsx lists it all. */
export const useBrowse = () => usePage("browse", "useBrowse");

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

/** A document's own text, below its title; with `level`, its title first, as a heading of that level. */
export function Passage({ code, level }) {
  const { passage, Text } = useSurface();
  const { title, body } = passage(code);
  return (
    <>
      {level ? createElement(`h${level}`, null, <Text inline linked>{title}</Text>) : null}
      {body ? <Text linked>{body}</Text> : null}
    </>
  );
}

/** An image of the repository, by its path from the template's own file. */
export const Image = ({ src, alt, ...rest }) => <img src={useSurface().image(src)} alt={alt} {...rest} />;

/** What a template's own markdown links become: read from the template's file, as any file's links are. */
export const Link = ({ href, children, ...rest }) => <a {...useSurface().href(href)} {...rest}>{children}</a>;

/**
 * Rows as a table. Each column is a `header` and a `value`: a field's name, or a function of the row that
 * returns what the cell shows. A column that is false, null or undefined is left out.
 */
export function Table({ rows, columns }) {
  const shown = columns.filter(Boolean);
  const cell = (row, { header, value }) => {
    if (typeof value === "function") return value(row);
    if (!(value in row)) throw new Error(`the column "${header}" shows \`${value}\`, which the query does not return; it returns ${Object.keys(row).join(", ")}`);
    return row[value];
  };
  return (
    <table>
      <thead><tr>{shown.map((c) => <th key={c.header}>{c.header}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{shown.map((c) => <td key={c.header}>{cell(row, c)}</td>)}</tr>)}</tbody>
    </table>
  );
}
