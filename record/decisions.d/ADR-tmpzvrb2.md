---
status: Active
title: "Templates show a record's entries with mantle's components for them, on a page, in a list and in a file"
version: 1
tags:
- architecture
- product
date: '2027-01-01'
summary: >-
  `"mantle"` gives templates React components shaped by luria's model: an
  entry is the context, and `<Title>`, `<Field>`, `<Relations>`, `<Body>` and
  the rest are about the entry around them. On a document's page that is the
  document; inside `<Entry of={row}>` it is a query's row. Names come from
  luria.yaml, order from views.yaml. Each list takes a function to show its
  parts another way, and `useEntry()` gives the data. A page of the docs is a
  template of its own. Rejected: plain MDX given props, drawn parts that know
  nothing of the record, ready-made sections, and one API per page.
influenced_by:
- ADR-tmpu7xfp
- ADR-017
- ADR-030
---

# ADR-tmpzvrb2: Templates show a record's entries with mantle's components for them, on a page, in a list and in a file

## Context

[ADR-tmpu7xfp](ADR-tmpu7xfp.md) makes each page every site has a template it ships, and
[ADR-tmpy9oim](ADR-tmpy9oim.md) lets a record lay out pages and files of its own. Both show the
same things: an entry, its standing, its fields, and what it is linked to
under names that depend on which side is asking. Two first versions left that
to templates. nucleation's then wrote its own `Entry`, `Codes`, `List` and
`Relations`, which any luria record would write again.

One version in between had no components at all: a template was plain MDX
given props ([mantle#153](https://github.com/dmarx/mantle/pull/153), reverted in
[mantle#155](https://github.com/dmarx/mantle/pull/155)). The owner chose instead "idiomatic react exposing
an opinionated templating API designed to integrate with luria".

## Decision

1. **The entry is the context.** `<Title>`, `<Field name>`, `<Fields>`,
   `<Relations>`, `<Backlinks>`, `<Body>` and `<Graph>` take no document: they
   are about the entry around them. A document's page supplies its own;
   `<Entry of={row}>` and `<Entries of={rows}>` supply a query's row, or a code.
   A row mantle's own list gives carries its fields as the site shows them, so
   `<Field name="status">` is a list's cell as well. Where a page is about no
   entry (a graph view, a chapter, a README), `<Body>`, `<Graph>` and
   `<Source>` are about the page.
2. **The names are luria's.** A relation is asked for as it reads from here
   (`extends`, `extended_by`), and labels and notes come from `luria.yaml`. A
   name the scheme doesn't declare is reported, with those it does.
3. **Opinionated first, open second.** Each component has the markup mantle's
   own pages use. `Entries`, `Fields`, `Relations` and `Backlinks` take a
   function that shows one item another way, and `useEntry()` gives a page's document as
   data (`useRow()`, inside an entry, its row): fields in views.yaml's order ([ADR-017](ADR-017.md)), links grouped and
   addressed. A template never parses frontmatter or spells a route.
4. **The page's own arrangement stays in its template**: headings, sections,
   what is beside what. mantle's shipped template is not privileged; it uses
   only what a site's copy can.
5. **A page of the docs is its own template**, `docs`, on the same components. It
   shares no layout with a record entry.

6. **Templates are React components.** A `.mdx` file is still one way to write
   one, for a page that is mostly prose, and imports the same components. No
   part of the API is there only for MDX.

A component whose part isn't there says so: a query's row has only its
columns, and no body or relations.

## What was checked

nucleation's maps of its lines and works, moved onto these components, lost
their file of entry helpers. The 60 files they write are the same to the byte.
On nucleation's record in Chromium, 61 of its pages and 155 documents, up to 8 of each of its 20
kinds, gave the same content as before, graphs and note marks included. Lists, terms, graph views and manuscripts, moved after
it, did too: 249 addresses on nucleation and 24 on luria's site.

## Alternatives considered

- **Plain MDX given props.** Nothing to learn beyond MDX, but then mantle
  knows nothing a template can use, and each record writes luria's ideas again.
- **Parts that only draw** (`<Value of={field}>`, and a hook for the rest).
  What this replaces. It works on one page, and a list can't use it.
- **Ready-made sections** (a `<RelationsPanel>` with its heading). Simpler to
  copy, and then changing what the page says would need mantle.
- **A component tree per page.** The same title and field would have a name
  for a page, another for a list, and another for a file.
- **Draw values, notes and graphs in React now.** Pages not yet moved show them
  from the same code, so there would be two of each until they are. What is
  inside a component can change then, with no change to a template.

## Consequences

- The names here are a contract with every site's templates. Adding one is
  free; removing or renaming one breaks copies, and the changelog says so.
- A document's page loads React, as search and Browse do, beside the query
  engine it waits for already.
- Chains, vocabularies and journals are luria's too, and have no components
  yet. Each is added when a template needs it.
