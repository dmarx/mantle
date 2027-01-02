// src/components/index.tsx
// What a page's template imports as "mantle" (ADR-tmpy9oim): a luria record as React components and hooks. Its entries
// are entry.tsx's; here are the rows, terms and passages a page is made from, and each page's own hook, whose data
// types.ts describes. A template is rendered in the visitor's browser and by the build that writes markdown files, so
// nothing here knows which: it asks the Surface it is rendered on (page.ts).
import { createElement } from "react";
import type { ComponentPropsWithoutRef } from "react";
import { usePage, useSurface } from "./page.ts";
import type { BrowsePage, CompositionProps, GraphView, HeaderPage, ListPage, ManuscriptPage, PagerProps, Paging, PassageProps, Row, SearchPage, TableColumn, TableProps, TalkPage, Term, TermIndex } from "./types.ts";

export type * from "./types.ts";
export { Backlinks, Body, Entries, Entry, EntryLinks, Field, Fields, Graph, Label, Relations, Source, Title, Value, useEntry, useRow } from "./entry.tsx";
export { EntryLink, Markdown } from "./text.tsx";

/** The rows of a query views.yaml names, run when the site was built. */
export const useRows = (query: string): Row[] => useSurface().rows(query);

/**
 * The vocabulary term a page is about: {value, label, blurb, code}, with its `vocabulary` on a page per term that
 * views.yaml names; templates/term.jsx lists what a term's own page has besides. Null on any other page.
 */
export function useTerm(): Term | null {
  const { term, page } = useSurface();
  return page?.name === "term" ? page.given.term : term;
}

/** The conversation, and how to go on with it: templates/talk.jsx lists it all. */
export const useTalk = (): TalkPage => usePage(["talk"], "useTalk");

/** The header above every page: templates/header.jsx lists it all. */
export const useHeader = (): HeaderPage => usePage(["header"], "useHeader");

/** The entries a page lists, and how: templates/list.jsx lists it all, templates/term.jsx what a term's page has of it. */
export const useList = (): ListPage => usePage(["list", "term"], "useList");

/** A field's terms: templates/terms.jsx lists it all. */
export const useTermIndex = (): TermIndex => usePage(["terms"], "useTermIndex");

/** The query a graph view is laid out from: templates/graph.jsx lists it all. */
export const useGraphView = (): GraphView => usePage(["graph"], "useGraphView");

/** A manuscript, or the chapter shown of it: templates/manuscript.jsx and templates/chapter.jsx list it all. */
export const useManuscript = (): ManuscriptPage => usePage(["manuscript", "chapter"], "useManuscript");

/** The search shown, and how to ask another: templates/search.jsx lists it all. */
export const useSearch = (): SearchPage => usePage(["search"], "useSearch");

/** Everything the site lists: templates/browse.jsx lists it all. */
export const useBrowse = (): BrowsePage => usePage(["browse"], "useBrowse");

/** A document's own text, below its title; with `level`, its title first, as a heading of that level. */
export function Passage({ code, level }: PassageProps) {
  const { passage, Text } = useSurface();
  const { title, body } = passage(code);
  return (
    <>
      {level ? createElement(`h${level}`, null, <Text inline linked>{title}</Text>) : null}
      {body ? <Text linked>{body}</Text> : null}
    </>
  );
}

/**
 * A page as its `root` passage lays it out: the passage, what its query finds, and its parts below it, as views.yaml's
 * `pages` and `files` have it with a `root` and no template. In a template, something can go around it.
 */
export function Composition({ root }: CompositionProps) {
  const { composition, Text } = useSurface();
  return <Text linked>{composition(root)}</Text>;
}

/** Which of a list's pages this is, and links to those either side: of the list its page shows, or of `of`, as a search's `answer` is. */
export const Pager = ({ of, ...rest }: PagerProps) => (of ? <At of={of} {...rest} /> : <AtList {...rest} />);
const AtList = (rest: Omit<PagerProps, "of">) => <At of={usePage(["list", "term"], "<Pager /> without `of`: useList")} {...rest} />;
const At = ({ of: { total, page, pages, previous, next }, ...rest }: { of: Paging }) => (
  <nav className="pages" aria-label="Pages" {...rest}>
    {previous && <a href={previous} rel="prev">Previous</a>}
    <span role="status">{total ? ` Page ${page} of ${pages} · ${total} documents ` : " No documents "}</span>
    {next && <a href={next} rel="next">Next</a>}
  </nav>
);

/** An image of the repository, by its path from the template's own file. */
export const Image = ({ src, alt, ...rest }: ComponentPropsWithoutRef<"img">) => <img src={useSurface().image(src)} alt={alt} {...rest} />;

/** What a template's own markdown links become: read from the template's file, as any file's links are. */
export const Link = ({ href, children, ...rest }: ComponentPropsWithoutRef<"a">) => <a {...useSurface().href(href)} {...rest}>{children}</a>;

/**
 * Rows as a table. Each column is a `header` and a `value`: a field's name, or a function of the row that
 * returns what the cell shows. A column that is false, null or undefined is left out.
 */
export function Table({ rows, columns }: TableProps) {
  const shown = columns.filter(Boolean) as TableColumn[];
  const cell = (row: Row, { header, value }: TableColumn) => {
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
