---
status: Proposed
title: "A page can be laid out from an MDX template, rendered with React"
version: 1
tags:
- architecture
- product
date: '2027-01-01'
summary: >-
  A page or a file can name a `template:`, an `.mdx` or `.jsx` file of the
  record's repository, in place of a root passage. It is given its
  data as props and its queries' rows, holds its own prose as markdown, and
  can import its own components. The same template is the page in
  the browser and the markdown written into the record. React is mantle's
  component model from here, adopted page by page. Rejected: MDX for the
  record's own entries, Markdoc, a renderer of our own, Preact, a framework
  such as Next.js or Astro, and porting the whole site at once.
influenced_by:
- ADR-010
- ADR-025
- ADR-026
---

# ADR-tmpy9oim: A page can be laid out from an MDX template, rendered with React

## Context

[ADR-026](ADR-026.md) lays a query's rows out by one of five generic layouts. Where none of
them fits, a record writes the markdown inside the SQL. Of the 24 queries on
nucleation's pages, 13 did, so what a page says and how it looks were
concatenated in one SELECT. And nothing on a page could move or respond: bodies are
sanitized, so a front page with an animated banner had no way in.

[ADR-026](ADR-026.md) lists "Jinja, or any template language" among its alternatives, and
cites [ADR-010](ADR-010.md) for it. What [ADR-010](ADR-010.md) rejected was keeping luria's Jinja views.
Its complaint was that a template mixes the selection with the prose. Here the
selection stays in `views.yaml`: see point 2. The owner asked
for templates to be revisited, for page customization that serves more than
nucleation, and against bespoke tooling.

## Decision

1. **A page or a file names a `template:`** in `views.yaml`, where it would
   name a `root`. `each:` works as it does for a composition, and a file's
   layout is `template`. Compositions stay, and a site without templates
   downloads nothing new.
2. **Queries select; the page says the rest.** A `sql` query with no `layout`
   returns rows. The page's headings and prose are markdown in the template,
   where someone editing the page will look for them. Text that other entries
   cite stays an entry, which `Passage` shows.
3. **A template is ordinary MDX and React.** What its page is about arrives as
   props (`{props.term.label}`). `"mantle"` exports only what those two can't
   know: `useRows` for a query's rows, `Doc` for a link to an entry, `Markdown`
   for text the record holds, `Passage`, `Table` and `Image`. A bare code in a
   template's prose is a link, as it is in the record (a remark plugin), and
   MDX's own `providerImportSource` says what a link and an image become.
   A name added here has to do what a prop or plain MDX can't. A misspelled
   component, query or field of the term stops the build and names the file.
4. **The template is rendered once at build time, and what it asked for is
   what its page is sent.** Nothing is declared twice. A page that asks in
   the browser for what it did not ask for then is refused by name. A page's
   components must therefore read the same data wherever they run; what
   differs in the browser goes in an effect.
5. **One template, two outputs.** In the browser React renders it. For a
   file, React's server renderer gives HTML, and rehype-remark and
   remark-stringify turn that into markdown. Text that is already markdown
   (a passage, a title) goes through as it was written. mantle's part is a
   small adapter: what a link, an image or a passage is on each side.
6. **React is loaded with the first page that uses it**, in files those pages
   share, so there is one copy. mantle's markdown pipeline is handed to a
   template for the same reason. mantle's own pages move to React one at a
   time, as templates it ships ([ADR-tmpu7xfp](ADR-tmpu7xfp.md)).

**A template is code, and the build runs it.** It can read whatever the
build can. Build a repository you would run a script of; do not build a
stranger's pull request with secrets in reach.

## What was checked

The map of a line in nucleation, rebuilt as a template. Both versions were
rendered through mantle's markdown pipeline and compared line by line, text
and links: all 27 pages and all 27 committed files were the same. The
markdown differs in two ways a reader does not see: a table's rule is written
`| - |`, and a list whose items had blank lines between them has none.

The front page, rebuilt as a template with an animated banner, was run in
Chromium at desktop and phone sizes, with reduced motion, and with canvas
unavailable. Safari and Firefox were not tried.

Cost, gzipped: 67 KB for React and the runtime, 4 KB shared, then 1.5 KB for
the line map and 6.5 KB for the front page with its banner. The page's own
script stays at 146 KB. The largest line map renders in about 0.3 s.

## Alternatives considered

- **Hooks for a page's data, and prose kept in passages.** The first version.
  The map of a line was an MDX file with no writing in it, its text in ten
  entries, and an author had to learn mantle's names for what MDX already has.
  MDX was chosen for its ergonomics, and that hid them.
- **MDX for the record's entries.** In a sample of 2,950 of nucleation's,
  60% did not parse as MDX, mostly for HTML comments, and 9% still did not
  with those removed. Entries are also read on GitHub and by agents, as
  markdown. They stay markdown.
- **Markdoc.** Declarative, so a template could run nothing, and every
  sampled entry parsed. But each loop, condition or computed column a page
  needed would be a tag added to mantle, which is the wait this removes.
- **A renderer of our own for MDX.** Two small ones worked. React and the
  remark tools do the same job and are someone else's to maintain.
- **Preact.** 5 KB against React's 69 KB, with a compatibility layer between
  it and the libraries written for React. The difference is small beside the
  query engine a visit already loads. It can be swapped in if that changes.
- **Next.js, Astro or another framework.** They would replace the build and
  the routing, which work, and bring a server-side data model to a site whose
  queries run in the browser.
- **Porting every page at once.** About 2,000 lines of interface code, with
  nothing to compare against until the end.
- **A component slot in a sanitized body**, for the banner alone. It solves
  the banner and leaves the SQL writing markdown.

## Consequences

- mantle gains React, MDX's esbuild plugin and five remark and rehype
  packages, and esbuild becomes a runtime dependency, since publishing files
  compiles templates.
- Two markdown parsers: markdown-it for the record's text, and remark for a
  template's own. They never read the same text. Merging them is left open.
- `mantle.affected` can't tell what a template reads, so it counts a
  template's file as affected by any change.
- A style sheet a component imports arrives as text, to place in a `<style>`.
