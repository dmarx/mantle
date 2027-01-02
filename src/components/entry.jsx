// src/components/entry.jsx
// An entry of the record, and what a template shows of it (ADR-tmpzvrb2). Each component here is about the entry
// around it: on a document's page that is the document, and inside <Entry> or <Entries> it is the row given there.
// So one set of components lays out a page, an item of a list and a file mantle writes.
import { createContext, Fragment, useContext, useLayoutEffect, useRef, useState } from "react";
import { Doc, Markdown } from "./text.jsx";
import { useSurface } from "./page.js";

const Around = createContext(null);

/** The entry around this component: templates/document.jsx lists what a page's has; a row has its query's columns. */
export function useEntry() {
  const row = useContext(Around);
  const { page } = useSurface();
  const entry = row ?? (["document", "docs"].includes(page?.name) ? page.given : null);
  if (!entry) throw new Error("there is no entry here: put this inside <Entry of={row}> or <Entries of={rows}>");
  return entry;
}

/** What a component is inside: the row around it, or what its page shows, an entry or not. */
function useAround() {
  const row = useContext(Around);
  return row ?? useSurface().page?.given ?? {};
}

const rowOf = (of) => (typeof of === "string" ? { code: of } : of);

/** `of`, a row or a code, as the entry around `children`; without them, its code, title and status, as far as it has them. */
export function Entry({ of, children }) {
  const around = useContext(Around);
  if (of) return <Around value={rowOf(of)}>{children ?? <Named />}</Around>;
  if (!around) throw new Error("<Entry /> needs `of`, a row or a code, unless it is inside another");
  return children ?? <Named />;
}
function Named() {
  const { code, title, status } = useEntry();
  return <><Doc code={code} />{title && <> — <Markdown inline>{title}</Markdown></>}{status && <> <em>({status})</em></>}</>;
}

// How a component shows each of its items: as the template says, where it says.
function each(children, name, item) {
  if (children === undefined || typeof children === "function") return children;
  throw new Error(`<${name}> takes a function that shows one ${item}, as {(${item}) => …}`);
}

/** A list of entries, rows or codes: each as <Entry> shows it, or as `children`, a function of the row, does. `empty` is what to say of none. */
export function Entries({ of, empty = "None.", children }) {
  const show = each(children, "Entries", "row");
  return <ul>{of.length ? of.map((row, i) => <li key={i}><Entry of={row}>{show?.(row)}</Entry></li>) : <li>{empty}</li>}</ul>;
}

/** Entries named in a sentence, by their codes: `CLAIM-1, CLAIM-2`. */
export const Codes = ({ of }) => of.map(rowOf).map(({ code }, i) => <Fragment key={code}>{i > 0 && ", "}<Doc code={code} /></Fragment>);

// What mantle's own code draws, once it is placed; what is inside is not React's.
function Drawn({ as: As = "span", part, of, ...rest }) {
  const { draw } = useAround();
  const node = useRef(null);
  const [gone, setGone] = useState(false);
  useLayoutEffect(() => {
    node.current.replaceChildren();
    draw[part](node.current, of, () => setGone(true));
  }, [draw, part, of]);
  return gone ? null : <As ref={node} {...rest} />;
}
const needs = (around, part, name) => {
  if (!around[part] && !around.draw?.[part]) throw new Error(`there is no ${name} here: <${name} /> is for a page that has one, and a row has only its query's columns`);
  return around;
};

/** Its title. On a document's page, as its text writes it where the text opens with one. */
export function Title(props) {
  const { title, draw } = useEntry();
  return draw?.title ? <Drawn part="title" {...props} /> : <Markdown inline>{title}</Markdown>;
}

/** Its text, less that title; where there is no entry, the text its page is for. */
export function Body(props) {
  needs(useAround(), "body", "Body");
  return <Drawn as="div" part="body" className="body" {...props} />;
}

/** The graph of what it is linked to, or what a chapter cites; nothing when it has none, or it can't be drawn. */
export const Graph = (props) => (needs(useAround(), "draw", "Graph").graph ? <Drawn as="section" part="graph" className="graph" {...props} /> : null);

/** What luria.yaml calls a field or a relation, with the note on what it means. */
export const Label = ({ of, ...props }) => <Drawn part="label" of={of} {...props} />;
/** A field's value as views.yaml has it shown: pills, links to its terms or text, each with the note on what it means. */
export const Value = ({ of, ...props }) => <Drawn part="value" of={of} {...props} />;

// The record's configuration says what a kind of entry can have. One with none of it shows nothing, and a name nobody declared says so.
function known(name, { scheme, declares }, what) {
  if (!declares.includes(name)) console.warn(`the template asks for the ${what} \`${name}\`, which ${scheme} does not declare; it declares ${declares.join(", ")}`);
}

/** One field by its name: its value, or nothing when the entry doesn't have it. */
export function Field({ name, ...props }) {
  const entry = useEntry();
  const has = entry.fields?.map((f) => f.name) ?? Object.keys(entry);
  if (!entry.declares && !has.includes(name)) throw new Error(`<Field name="${name}" />: the row does not have it; it has ${has.join(", ")}`);
  if (!entry.fields) {
    return entry[name] === null ? null : <Markdown inline>{String(entry[name])}</Markdown>;
  }
  const field = entry.fields.find((f) => f.name === name);
  if (field) return <Value of={field} {...props} />;
  known(name, entry, "field");
  return null;
}

/** Its fields, those views.yaml's `document` puts in the `header` or among the `facts`: as a list of names and values, or as `children`, a function of each, shows it. */
export function Fields({ in: place = "facts", children }) {
  const fields = needs(useEntry(), place, "Fields")[place];
  const show = each(children, "Fields", "field");
  if (show) return fields.map((f) => <Fragment key={f.name}>{show(f)}</Fragment>);
  if (!fields.length) return null;
  return <dl className={place}>{fields.map((f) => <Fragment key={f.name}><Label of={f} as="dt" /><Value of={f} as="dd" /></Fragment>)}</dl>;
}

const Linked = ({ code, title }) => <><Doc code={code} />{title && <> <span className="doc-title">{title}</span></>}</>;

/**
 * What it is linked to by the record's relations, each as it reads from here ("Extends", "Extended by"): `only` or `except` names some.
 * `children`, a function of a relation, shows it another way.
 */
export function Relations({ only, except, children }) {
  const entry = needs(useEntry(), "relations", "Relations");
  const [some, not] = [only, except].map((names) => names && [names].flat());
  for (const name of [...some ?? [], ...not ?? []]) known(name, entry, "relation");
  const show = each(children, "Relations", "relation");
  const shown = entry.relations.filter(({ reading }) => (some?.includes(reading) ?? true) && !not?.includes(reading));
  return shown.map((r) => <Fragment key={r.reading}>{show ? show(r) : (
    <>
      <Label of={r} as="h3" data-reading={r.reading} />
      <ul>{r.links.map((l, i) => <li key={i}><Linked {...l} /></li>)}</ul>
    </>
  )}</Fragment>);
}

/** What links to it by a relation that has no name read from here, and what cites it. */
export function Backlinks({ children }) {
  const { linkedFrom } = needs(useEntry(), "linkedFrom", "Backlinks");
  const show = each(children, "Backlinks", "link");
  if (!linkedFrom.length) return null;
  return <ul>{linkedFrom.map((l, i) => <li key={i}>{show ? show(l) : <><span className="rel">{l.relation}</span><Linked {...l} /></>}</li>)}</ul>;
}

/** A link to the file it is written in, where the repository shows it; nothing when that is nowhere. */
export function Source(props) {
  const { source } = useAround();
  if (!source) return null;
  return <a className="source-link" href={source.href} rel="noopener" target="_blank" title={source.path} {...props}>Source on {source.label}</a>;
}
