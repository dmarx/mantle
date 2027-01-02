// src/components/entry.tsx
// An entry of the record, and what a template shows of it (ADR-tmpzvrb2). Each component here is about the entry
// around it: on a document's page that is the document, and inside <Entry> or <Entries> it is the row given there.
// So one set of components lays out a page, an item of a list and a file mantle writes.
// What goes around it is the same everywhere: `as` names the element, and other attributes are that element's.
import { createContext, createElement, Fragment, useContext, useLayoutEffect, useRef, useState } from "react";
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";
import { EntryLink, Markdown } from "./text.tsx";
import { useSurface } from "./page.ts";
import type { BacklinksProps, EntryLinksProps, DocumentEntry, Draw, EntriesProps, EntryProps, FieldProps, FieldsProps, Given, LabelProps, LinkedEntry, PartProps, RelationsProps, Row, ValueProps } from "./types.ts";

const Around = createContext<Row | null>(null);

// The entry around a component: a row, or the document its page shows.
function useShown(): Row {
  const row = useContext(Around);
  const { page } = useSurface();
  const entry = row ?? (["document", "docs"].includes(page?.name) ? page.given : null);
  if (!entry) throw new Error("there is no entry here: put this inside <Entry of={row}> or <Entries of={rows}>");
  return entry;
}

/** The document a page shows: templates/document.jsx lists what it has. Inside <Entry of={row}>, useRow() gives that row. */
export function useEntry(): DocumentEntry {
  if (useContext(Around)) throw new Error("useEntry() is for the document a page shows; inside <Entry of={row}> or <Entries of={rows}>, useRow() gives the row");
  return useShown() as DocumentEntry;
}

/** The row around a component inside <Entry of={row}> or <Entries of={rows}>: its query's columns, by name. */
export function useRow(): Row {
  const row = useContext(Around);
  if (!row) throw new Error("useRow() is for a component inside <Entry of={row}> or <Entries of={rows}>");
  return row;
}

/** What a component is inside: the row around it, or what its page shows, an entry or not. */
function useAround(): Given<Row> {
  const row = useContext(Around);
  const { page } = useSurface();
  return row ?? page?.given ?? {};
}

const rowOf = (of: Row | string): Row => (typeof of === "string" ? { code: of } : of);
// What a component shows, in an element only where the template asks for one.
const within = ({ as, ...rest }: PartProps, shown: ReactNode, tag: ElementType = "span") =>
  (as || Object.keys(rest).length ? createElement(as ?? tag, rest, shown) : <>{shown}</>);

/** `of`, a row or a code, as the entry around `children`; without them, its code, title and status, as far as it has them. */
export function Entry({ of, children }: EntryProps) {
  const around = useContext(Around);
  if (of) return <Around value={rowOf(of)}>{children ?? <Named />}</Around>;
  if (!around) throw new Error("<Entry /> needs `of`, a row or a code, unless it is inside another");
  return <>{children ?? <Named />}</>;
}
function Named() {
  const { code, title, status } = useShown();
  return <><EntryLink code={code} />{title && <> — <Markdown inline>{title}</Markdown></>}{status && <> <em>({status})</em></>}</>;
}

// How a component shows each of its items: as the template says, where it says.
function each<T>(children: T, name: string, item: string): T {
  if (children === undefined || typeof children === "function") return children;
  throw new Error(`<${name}> takes a function that shows one ${item}, as {(${item}) => …}`);
}

/** A list of entries, rows or codes: each as <Entry> shows it, or as `children`, a function of the row, does. `empty` is what to say of none. */
export function Entries({ of, empty = "None.", children, as: As = "ul", ...rest }: EntriesProps) {
  const show = each(children, "Entries", "row");
  return <As {...rest}>{of.length ? of.map((row, i) => <li key={i}><Entry of={row}>{show?.(row)}</Entry></li>) : <li>{empty}</li>}</As>;
}

/** Entries named in a sentence, by their codes: `CLAIM-1, CLAIM-2`. */
export const EntryLinks = ({ of }: EntryLinksProps) => <>{of.map(rowOf).map(({ code }, i) => <Fragment key={code}>{i > 0 && ", "}<EntryLink code={code} /></Fragment>)}</>;

// What mantle's own code draws, once it is placed; what is inside is not React's.
function Drawn({ as: As = "span", what, of, ...rest }: PartProps & { what: keyof Draw; of?: unknown }) {
  const { draw } = useAround();
  const node = useRef<HTMLElement>(null);
  const [gone, setGone] = useState(false);
  useLayoutEffect(() => {
    node.current.replaceChildren();
    draw[what](node.current, of, () => setGone(true));
  }, [draw, what, of]);
  return gone ? null : <As ref={node} {...rest} />;
}
// A component whose part isn't there says so, rather than show nothing.
const needs = (around: Given<Row>, part: string, name: string) => {
  if (!(part in around) && !around.draw?.[part as keyof Draw]) throw new Error(`there is no ${name} here: <${name} /> is for a page that has one, and a row has only its query's columns`);
  return around;
};
const draws = (around: Given<Row>, part: keyof Draw, name: string) => {
  if (!around.draw?.[part]) throw new Error(`<${name} /> is for a field as a page of mantle's shows it, and there is none here: for a query's row, use <Field name="…" />`);
};

/** Its title. On a document's page, as its text writes it where the text opens with one. */
export function Title(props: PartProps) {
  const entry = useShown();
  if (entry.draw?.title) return <Drawn what="title" {...props} />;
  if (!("title" in entry)) throw new Error(`<Title /> has no title to show: the entry around it has only ${Object.keys(entry).join(", ")}. A code alone is no row; give <Entry of> a query's row that has a \`title\``);
  return entry.title ? within(props, <Markdown inline>{entry.title}</Markdown>) : null;
}

/** Its text, less that title; where there is no entry, the text its page is for. */
export function Body(props: PartProps) {
  needs(useAround(), "body", "Body");
  return <Drawn as="div" what="body" className="body" {...props} />;
}

/** The graph of what it is linked to, or what a chapter cites; nothing when it has none, or it can't be drawn. */
export const Graph = (props: PartProps) => (needs(useAround(), "graph", "Graph").graph ? <Drawn as="section" what="graph" className="graph" {...props} /> : null);

/** What luria.yaml calls a field or a relation, with the note on what it means. */
export function Label({ of, ...props }: LabelProps) {
  draws(useAround(), "label", "Label");
  return <Drawn what="label" of={of} {...props} />;
}
/** A field's value as views.yaml has it shown: pills, links to its terms or text, each with the note on what it means. */
export function Value({ of, ...props }: ValueProps) {
  draws(useAround(), "value", "Value");
  return <Drawn what="value" of={of} {...props} />;
}

// The record's configuration says what a kind of entry can have. One with none of it shows nothing, and a name nobody declared says so.
function known(name: string, { scheme, declares }: Given<Row>, what: string) {
  if (!declares.includes(name)) console.warn(`the template asks for the ${what} \`${name}\`, which ${scheme} does not declare; it declares ${declares.join(", ")}`);
}

/** One field by its name: its value, or nothing when the entry doesn't have it. */
export function Field({ name, ...props }: FieldProps) {
  const entry = useShown();
  const has = entry.fields?.map((f: DocumentEntry["fields"][0]) => f.name) ?? Object.keys(entry);
  if (!entry.declares && !has.includes(name)) throw new Error(`<Field name="${name}" />: the row does not have it; it has ${has.join(", ")}`);
  if (!entry.fields) {
    return entry[name] === null ? null : within(props, <Markdown inline>{String(entry[name])}</Markdown>);
  }
  const field = entry.fields.find((f: DocumentEntry["fields"][0]) => f.name === name);
  if (field) return <Value of={field} {...props} />;
  known(name, entry, "field");
  return null;
}

/**
 * Its fields, those views.yaml's `document` puts in the `header` or among the `facts`: as a list of names and values, or as
 * `children`, a function of each, shows it.
 */
export function Fields({ in: place = "facts", children, ...props }: FieldsProps) {
  const fields: DocumentEntry["fields"] = needs(useShown(), place, "Fields")[place];
  const show = each(children, "Fields", "field");
  if (show) return within(props, fields.map((f) => <Fragment key={f.name}>{show(f)}</Fragment>), "div");
  if (!fields.length) return null;
  const { as: As = "dl", ...rest } = props;
  return <As className={place} {...rest}>{fields.map((f) => <Fragment key={f.name}><Label of={f} as="dt" /><Value of={f} as="dd" /></Fragment>)}</As>;
}

const Linked = ({ code, title }: LinkedEntry) => <><EntryLink code={code} />{title && <> <span className="doc-title">{title}</span></>}</>;

/**
 * What it is linked to by the record's relations, each as it reads from here ("Extends", "Extended by"): `only` or `except` names some.
 * `children`, a function of a relation, shows it another way.
 */
export function Relations({ only, except, children, ...props }: RelationsProps) {
  const entry = needs(useShown(), "relations", "Relations");
  const [some, not] = [only, except].map((names) => names && [names].flat());
  for (const name of [...some ?? [], ...not ?? []]) known(name, entry, "relation");
  const show = each(children, "Relations", "relation");
  const shown = (entry.relations as DocumentEntry["relations"]).filter(({ reading }) => (some?.includes(reading) ?? true) && !not?.includes(reading));
  if (!shown.length) return null;
  return within(props, shown.map((r) => <Fragment key={r.reading}>{show ? show(r) : (
    <>
      <Label of={r} as="h3" data-reading={r.reading} />
      <ul>{r.links.map((l, i) => <li key={i}><Linked {...l} /></li>)}</ul>
    </>
  )}</Fragment>), "div");
}

/** What links to it by a relation that has no name read from here, and what cites it. */
export function Backlinks({ children, as: As = "ul", ...rest }: BacklinksProps) {
  const linkedFrom: DocumentEntry["linkedFrom"] = needs(useShown(), "linkedFrom", "Backlinks").linkedFrom;
  const show = each(children, "Backlinks", "link");
  if (!linkedFrom.length) return null;
  return <As {...rest}>{linkedFrom.map((l, i) => <li key={i}>{show ? show(l) : <><span className="rel">{l.relation}</span><Linked {...l} /></>}</li>)}</As>;
}

/** A link to the file it is written in, where the repository shows it; nothing when that is nowhere. */
export function Source(props: ComponentPropsWithoutRef<"a">) {
  const { source } = needs(useAround(), "source", "Source");
  if (!source) return null;
  return <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path} {...props}>Source on {source.label}</a>;
}
