// src/components/index.jsx
// What a page's template imports as "mantle" (ADR-tmpy9oim): a luria record as React components and hooks. Its entries
// are entry.jsx's; here are the rows, terms and passages a page is made from. A template is rendered in two places, the visitor's browser and the build
// that writes markdown files, so nothing here knows which: it asks the Surface it is rendered on.
//
// A surface is {term, rows(query), passage(code), href(target), doc(code), image(src), Text}:
// src/template-page.jsx is the browser's, scripts/templates.mjs the build's.
import { createElement } from "react";
import { Surface, usePage, useSurface } from "./page.js";

export { Surface };
export { Backlinks, Body, Codes, Entries, Entry, Field, Fields, Graph, Label, Relations, Source, Title, Value, useEntry } from "./entry.jsx";
export { Doc, Markdown } from "./text.jsx";

/** The rows of a query views.yaml names, run when the site was built. */
export const useRows = (query) => useSurface().rows(query);

/**
 * The vocabulary term a page is about: {value, label, blurb, code}, with its `vocabulary` on a page per term that
 * views.yaml names; templates/term.jsx lists what a term's own page has besides. Null on any other page.
 */
export function useTerm() {
  const { term, page } = useSurface();
  return page?.name === "term" ? page.given.term : term;
}

/** The conversation, and how to go on with it: templates/talk.jsx lists it all. */
export const useTalk = () => usePage(["talk"], "useTalk");

/** The header above every page: templates/header.jsx lists it all. */
export const useHeader = () => usePage(["header"], "useHeader");

/** The entries a page lists, and how: templates/list.jsx lists it all, templates/term.jsx what a term's page has of it. */
export const useList = () => usePage(["list", "term"], "useList");

/** A field's terms: templates/terms.jsx lists it all. */
export const useTermIndex = () => usePage(["terms"], "useTermIndex");

/** The query a graph view is laid out from: templates/graph.jsx lists it all. */
export const useGraphView = () => usePage(["graph"], "useGraphView");

/** A manuscript, or the chapter shown of it: templates/manuscript.jsx and templates/chapter.jsx list it all. */
export const useManuscript = () => usePage(["manuscript", "chapter"], "useManuscript");

/** The search shown, and how to ask another: templates/search.jsx lists it all. */
export const useSearch = () => usePage(["search"], "useSearch");

/** Everything the site lists: templates/browse.jsx lists it all. */
export const useBrowse = () => usePage(["browse"], "useBrowse");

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

/** Which of a list's pages this is, and links to those either side. */
export function Pages() {
  const { total, page, pages, previous, next } = useList();
  return (
    <nav id="pages" aria-label="Pages">
      {previous && <a href={previous} rel="prev">Previous</a>}
      <span role="status">{total ? ` Page ${page} of ${pages} · ${total} documents ` : " No documents "}</span>
      {next && <a href={next} rel="next">Next</a>}
    </nav>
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
