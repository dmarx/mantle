---
status: Active
title: "One command shows a change to a site as it is made"
version: 1
tags:
- product
- mechanism
date: '2027-01-02'
summary: >-
  `npm run dev ../my-record` builds a record's site, serves it, makes again
  only what a saved file needs, and reloads the page. What stops a build is
  shown in the page. It writes the record a `jsconfig.json`, so an editor
  completes `"mantle"` and the record's own field names. Rejected: leaving the
  choice of build to the author, a bundler's dev server, and a package on npm.
influenced_by:
- ADR-tmpu7xfp
- ADR-tmpda44v
---

# ADR-tmplhll7: One command shows a change to a site as it is made

## Context

To see a change, an author chose between three commands by what they had
edited, and reloaded. `build-site.sh` always works and is the slowest.
`build.mjs` is quick, and shows nothing new when the change was to
`views.yaml` or to a query. And an editor open on the record couldn't find
`"mantle"`, so it completed nothing, though the types are there ([ADR-tmpda44v](ADR-tmpda44v.md)).

## Decision

1. **`npm run dev ../my-record`**, in mantle's folder, builds the site, serves
   it, and watches the record (`scripts/dev.mjs`).
2. **It runs the least that shows the change** (`scripts/dev-plan.mjs`). A
   template is bundled again. One that the record's own pages use has those
   pages laid out again first. Anything of the record (markdown, yaml, an
   image) has the whole site made again. One build runs at a time.
3. **What stops a build is shown in the page**, over the last version that worked, and
   goes when it is mended.
4. **It writes `jsconfig.json`** in a record that has neither that nor a
   `tsconfig.json`. It points at the copy of mantle it ran from, and at types
   made from the record. The editor completes names and marks nothing: what
   the checker says of working JavaScript is mostly noise, and the build says
   the rest.
5. **The parts are the ones a deploy runs.** What is seen here is what is
   published, except that nothing is kept by the browser.

## Alternatives considered

- **esbuild's or Vite's own server.** They rebuild a bundle. Most of what
  changes here is made by other steps, which they don't know of.
- **`mantle` as a package on npm**, so a record needs no clone beside it. The
  build also needs mantle's Python. Worth another look with releases.
- **Write the files of `files:` too.** They are the record's own, and its CI
  writes them.

## Consequences

- On a new record a template's change is seen in about 2 s, and an entry's in
  about 5. On nucleation's, whose pages take longest to lay out, a change to
  its front page took 4.
- An entry's change on a large record takes as long as a build of it does. `--built`
  starts from the last one, which is enough to work on templates.
