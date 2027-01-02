---
status: Proposed
title: "mantle's own pages are templates it ships, and a site changes one by copying it"
version: 1
tags:
- architecture
- product
date: '2027-01-01'
summary: >-
  Each page every site has is a template in mantle's `templates/`, written
  against the same `"mantle"` module a site's own templates use. A site
  changes one by copying the file into its repository and naming the copy in
  `views.yaml` (`templates: {search: PATH}`). What a page shows comes from one
  hook named after it, and that hook is the contract. Search and Browse are
  the first two. Rejected: an override interface beside built-in pages, slots
  and options, replacing by file name alone, and copying every template into
  every site.
influenced_by:
- ADR-tmpy9oim
- ADR-017
- DP-007
---

# ADR-tmpu7xfp: mantle's own pages are templates it ships, and a site changes one by copying it

## Context

[ADR-tmpy9oim](ADR-tmpy9oim.md) let a site lay out its own pages and files from templates, and left
mantle's pages, search, Browse, a document and the rest, as code in `src/`.
The plan was to add a way to override them. The owner asked for templates all
the way down instead: a built-in page should be a template mantle ships, that
a site can modify directly.

That is a better test of the templates as well. While mantle's pages have
their own way to be made, nothing says whether a template can do what they do.

## Decision

1. **Each page every site has is one file in `templates/`**, named for the
   page. Nothing in it is special: it imports from `"mantle"` and React, and
   from nothing else, so a copy of it works in any repository as it is.
2. **A site changes a page by naming a template of its own** in `views.yaml`:
   `templates: {search: templates/search.jsx}`. It is built on mantle's
   ([ADR-tmpvu5cr](ADR-tmpvu5cr.md)) or is a changed copy of it. A page the site
   doesn't name stays mantle's. A name mantle ships no template for is refused.
3. **What a page shows comes from mantle's components and hooks.** Entries, and
   the text a page is for, are shown by components ([ADR-tmpzvrb2](ADR-tmpzvrb2.md)). The
   rest comes from a hook for the kind of page, such as `useSearch()` or
   `useList()`. The comment at the top of the shipped file lists what it
   gives. Addresses come with it as `href`, so a template spells no route.
   mantle finds the data; the template decides what is shown and how.
4. **The components and hooks are the contract.** Adding to what one gives is free. Taking away
   or renaming breaks sites' copies, so it is a breaking change, and the
   changelog says so. They are written down as types, which the build checks
   templates against ([ADR-tmpda44v](ADR-tmpda44v.md)).
5. **These pages are made in the browser only**, from what the visitor asks
   for. `useRows` and `Passage`, whose answers are found at build time, are
   refused by name in them for now.
6. **The header is written when the site is built, then taken over.** It is on
   every page, so it can't wait for React as a page can. The build renders its
   template into `index.html` with what it was given, and the browser goes on
   from that markup (React's hydration). What was typed, chosen or asked in
   the meantime is kept. A header can't show the record's text, which isn't
   read yet, and a mistake in its template stops the build. One that
   differs in the browser, by a date or a translation, is drawn again, and one
   whose template fails there goes back to what the build wrote. Neither
   touches the page.

## What was checked

On nucleation's record in Chromium, three sites were compared: the pages as
they were before React, the shipped templates, and a site that names unchanged
copies of both from another directory. 26 search addresses and Browse gave the
same content in all three.

## Alternatives considered

- **Built-in pages with an override interface.** Two ways to make a page, and
  the one sites get is the one mantle doesn't use, so its gaps are found by
  sites.
- **Slots and options** (a header here, a column there). Each is a guess at
  what a site will want. [ADR-017](ADR-017.md)'s choices, which field goes where, are of
  this kind and stay, because they need no code.
- **Replacing by file name alone**: a `templates/search.jsx` in the record
  replaces search. Less to write, but a file named for another purpose would
  replace a page without saying so. nucleation already has a `templates/`.
- **Copying every template into every site.** Then no site gets a later
  improvement to a page it never meant to change.

## Consequences

- A site's copy is its own. Later changes to mantle's template don't reach
  it; the way back is to compare the two files, or stop naming it.
- Search and Browse load React, about 70 KB gzipped once a visit. Browse
  loaded none before.
- Each template is a file, fetched when it is first shown, and a deploy that
  changes one removes the old. So a page opened before a deploy may ask for a
  file that has gone. It then finds that the site was published again and
  loads it again, once (`src/redeployed.js`): a tab that did so never does
  again until a page is shown, so no host can keep it loading. A reader in a
  conversation is told instead.
- Lists, term indexes, terms, graph views, manuscripts, their chapters, a
  front page that is a file and the conversation are templates too. So is the
  header. What stays in `src/` is what no page is made of: `index.html` and
  its styles, the routes, and the strip that links the pages about one term
  ([ADR-028](ADR-028.md)). A document, the largest contract, came after
  search and Browse ([ADR-tmpzvrb2](ADR-tmpzvrb2.md)).
