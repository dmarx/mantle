---
status: Active
title: "What a template can rely on is mantle's types, and the build checks templates against them"
version: 1
tags:
- architecture
- product
date: '2027-01-02'
summary: >-
  `src/components/types.ts` says what every hook and component of `"mantle"`
  gives and takes. mantle's own tests check its pages' data against it, and
  the build runs the TypeScript checker over a site's templates, which stay
  plain `.jsx`. A name that isn't there stops the build with its line. What
  else the checker says of an author's JavaScript is ignored. Rejected:
  failing on everything it says, and checking names when a page opens.
influenced_by:
- ADR-tmpzvrb2
- ADR-tmpu7xfp
---

# ADR-tmpda44v: What a template can rely on is mantle's types, and the build checks templates against them

## Context

A site's copy of a template is its own ([ADR-tmpu7xfp](ADR-tmpu7xfp.md)), so what it
uses of mantle is a contract. The contract was written in comments. In a
review, six templates were each given one misspelt name. The build passed
five: three showed a blank, one a header whose links had no text, and one
failed when a reader opened the page. A rename in mantle would do the same to
every copy. [ADR-tmpy9oim](ADR-tmpy9oim.md)'s "a misspelled name stops the build" was true
only of imports.

## Decision

1. **The contract is `src/components/types.ts`**: an interface for what each
   hook gives and each component takes. What they don't name is mantle's own,
   whatever a console shows. The comment atop each shipped template says it in
   words.
2. **mantle is held to it.** The components are written in TypeScript, and
   what builds each page's data is checked against the same interfaces
   (`tests/check-templates.test.js`).
3. **The build checks a site's templates**, and the files they import, before
   it bundles them (`scripts/check-templates.mjs`). Templates stay plain
   `.jsx`. It fails on a variable, an export, or a part of mantle's that isn't
   there, and on an attribute spelled as HTML spells it (`class`), which React
   drops. It names the line. A copy of one of mantle's pages that reads a query,
   a passage or an image is refused too, since such a page can't. So is one that
   names a field or a relation the record lacks: the types it is checked with are
   made from the record (`names` in `data/manifest.json`). On a page of the record's own a
   field is a query's column, which isn't known here. A file mantle writes is checked as it is
   published.
4. **Nothing else it says counts.** nucleation's ice animation works, and the
   checker has seven complaints about it, all about types nobody wrote. An
   author who knows better than the checker writes `// @ts-ignore` above the
   line.
5. **Classes, ids and input names are part of it too**, those the shipped
   templates use: mantle's styles are keyed to them, and the header is read by
   its inputs' names until React has it.

With the contract written down, these were settled while no published site had
a copy:

- `as` and attributes go to the element around what a component shows,
  everywhere. They were dropped by some.
- A component whose part isn't there says so, `<Title>`, `<Value>`, `<Label>` and
  `<Source>` included, and `<Markdown>` refuses an element.
- `useEntry()` is the document a page shows. Inside `<Entry of={row}>`,
  `useRow()` gives the row. One hook for both had no one type.
- `<Pages>` is `<Pager>`, and takes the pages of a search as well as a list's.
- `Surface` is no longer exported, and no shipped template spells a route.

## Alternatives considered

- **Fail on everything the checker says.** One rule and no filter, but it
  refuses code that works, in words few authors would follow.
- **Check names as a page is drawn**, with an object that throws for a name it
  lacks, as a page's `term` has at build time. No dependency, and a reader
  finds the mistake before its author does.
- **Ask authors to write TypeScript.** More is checked, by more to learn.

## Consequences

- TypeScript and React's types are dependencies. The check takes under half a
  second.
- Not checked: an `.mdx` template, which MDX compiles, and what only it
  imports (nucleation's maps, for now); the columns of a query's row; a name
  passed through a component's own untyped props (so a part of a page is better
  asking the hook itself); and a field or relation named by a variable, which
  still warns in the console.
- A breaking change in mantle fails the build of a site whose templates it
  breaks, and the site published before stays up.
