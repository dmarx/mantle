---
status: Active
title: "A site's template can be built on the page mantle ships, and a copy is the last resort"
version: 1
tags:
- architecture
- product
date: '2027-01-02'
summary: >-
  A template imports mantle's page as `"mantle/pages/NAME"` and shows it with
  something added. An entry's page also gives its sections, to rearrange.
  mantle's later changes then reach the site. An entry's values are had by
  name, and links to entries are named for what they are. Rejected: slots and
  options, and every page's sections.
influenced_by:
- ADR-tmpu7xfp
- ADR-tmpzvrb2
- ADR-tmpda44v
---

# ADR-tmpvu5cr: A site's template can be built on the page mantle ships, and a copy is the last resort

## Context

A site changed a page by copying mantle's file ([ADR-tmpu7xfp](ADR-tmpu7xfp.md)). In a trial, one
link in the header meant owning 60 lines. A banner, a move and a deletion on an
entry's page meant owning 110, of which 22 were the author's. A footer on
every page meant owning them all. Nothing mantle improved in those
pages would have reached the site again.

Docusaurus lets an author wrap a component or copy it, and says to
"[prefer wrapping whenever possible](https://docusaurus.io/docs/swizzling)".

## Decision

1. **`"mantle/pages/NAME"` is the page mantle ships**, for every page. A
   template shows it with things before or after it.
2. **An entry's page exports its sections**: `Header`, `Defines`, `Links`,
   `CitedIn` and `Explore`. It is the page with the most in it, and the one the
   trial rearranged. Another page's are added when a site needs them.
3. **These names are part of the contract** ([ADR-tmpda44v](ADR-tmpda44v.md)): the pages, the
   sections, and the class names a rearranged page is laid out with. What is
   inside a section is not.
4. **A copy is for changing what is inside one.** The guide says so, after the
   other two.
5. **`values` gives an entry's fields by name**, as `row.values.status`. `fields`
   stays, for their labels and order. Every author so far had
   searched `fields` for one.
6. **Names that misled are changed while it is free.** `<Doc>` is `<EntryLink>`,
   and `<Codes>` is `<EntryLinks>`: beside pages called `document` and `docs` and
   entries coded `DOC`, a link had the least claim to the word. `title` of
   `useSearch()` is `likeTitle`, and `near` in the header is `nearby`.

## Alternatives considered

- **Slots**: a place for an addition at the top or foot of each page. Each is a
  guess at what sites want, and wrapping gives those two without one.
- **Every page's sections, now.** Each name is one mantle must keep.
- **Columns of a query and fields of an entry in one shape**, so that
  `row.status` works for both. A field called `title` or `kind` would then hide
  what the row says of itself.

## Consequences

- With the sections, the trial's entry page is 14 lines.
- A page built on mantle's changes when mantle's does. That is the point, and
  it can move what a site put beside it.
- A footer everywhere still takes a template for each page, though one of a few
  lines. One frame around them all could be added if it is asked for.
