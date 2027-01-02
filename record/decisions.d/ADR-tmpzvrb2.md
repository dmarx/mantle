---
status: Proposed
title: "A document's page is a template given what the record says of it, and nodes mantle has drawn"
version: 1
tags:
- architecture
- product
date: '2027-01-01'
summary: >-
  `templates/document.jsx` lays out a document's page, and a site can copy and
  change it. Its props are data: identity, fields in views.yaml's order, links
  under how they read, citations, and the addresses of what it links to. What
  takes mantle's own code to draw (the text, a field's value or name with its
  note, the graph) is a prop too, a node the template places: `{body}`. A page
  of the site's documentation is a template of its own, `templates/docs.jsx`.
  Rejected: giving the raw row, giving only ready-made sections, components
  that fetch the parts, and one template for both kinds of page.
influenced_by:
- ADR-tmpu7xfp
- ADR-017
- ADR-030
---

# ADR-tmpzvrb2: A document's page is a template given what the record says of it, and nodes mantle has drawn

## Context

[ADR-tmpu7xfp](ADR-tmpu7xfp.md) makes each page every site has a template it ships, and names
a page's props as the contract a site's copy depends on. Search and
Browse show lists, which are all data. A document's page also shows things
that are not: a body run through the sanitizer, values drawn as pills or links
with notes that open on them ([ADR-030](ADR-030.md)), and a graph drawn by another library
after the page is up.

## Decision

1. **Its props are data, already read.** Fields come as `header` and `facts`,
   in the order and with the names views.yaml gives ([ADR-017](ADR-017.md)); links come
   grouped under how each reads from here; anything to link to comes as an
   `href`. A template never parses frontmatter, spells a route or opens the
   manifest.
2. **What takes mantle's own code to draw is a node**, placed like any other
   value: `{title}`, `{body}`, `{graph}`, and a field's `{f.label}` and
   `{f.value}`. The template says where each goes and in what element. What is
   inside is mantle's, and not promised.
3. **A field's own value is given beside them** as `raw`, so a template can
   show a field its own way.
4. **views.yaml's choices still hold.** Which fields lead and which are hidden
   need no code, and a site that only wants those copies nothing.
5. **A page of the docs is its own template**, `docs`, given the same. It
   shares no layout with a record entry.

## What was checked

On nucleation's record in Chromium: 563 documents, up to 32 of each of its 20
kinds, gave the same content as the page before this, graphs (377) and note
marks (6,364) included. So did all 95 sampled from luria's record, whose site
has docs pages. Screenshots at desktop and phone sizes were identical to the
pixel. Notes, hover text, a graph's colours in the dark, going back, two
documents asked for at once and a code that names nothing behaved the same.
The time to show a document did not change (a median of 107 and 108 ms).

That was the first version, with hooks and components. Given props instead,
227 documents of the 20 kinds showed the same content again, and a
document's page written in a dozen lines of MDX worked.

## Alternatives considered

- **Give the row as the record holds it.** Each copy would then hold its own
  idea of how links read and what a field is called, and break whenever the
  export changed.
- **Components that fetch the parts** (`<Body>`, `<Value of={field}>`), with a
  hook for the data. The first version. Six names to learn for what a prop
  does, and the smallest page had to import most of them.
- **Give ready-made sections** (`<Facts>`, `<Relations>`). Simpler to copy, and
  then the page isn't a template: changing how a fact looks would need mantle.
- **Draw the values, the notes and the graph in React now.** Lists and
  manuscripts show the same pills and graphs from the same code, so there would
  be two of each until those pages move. What is inside a node can change
  then, with no change to a template.
- **One template for entries and docs pages.** It would be two layouts behind
  an `if`, and a site would have to copy both to change one.

## Consequences

- A document's page loads React, as search and Browse do, beside the query
  engine it waits for already.
- A node is filled in when it is placed. Placed in two places, it is made
  twice. Each sits in an element of its own, a bare `<span>` or `<div>`.
- Lists, terms, graphs, manuscripts, the conversation and the frame are still
  to move.
