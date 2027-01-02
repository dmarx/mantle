---
status: Active
title: "mantle's documentation is documents of its record, which mantle publishes"
version: 1
tags:
- process
- product
date: '2027-01-02'
summary: >-
  A guide is a `DOC` document in `record/docs.d/`. mantle writes it to the
  file its `path` names and shows it in the Docs part of its own site, so it
  is searched and linked like the rest of the record. Taken from luria's
  record. A test holds the guide to changing a page to what `"mantle"`
  exports.
influenced_by:
- ADR-tmpu7xfp
- ADR-tmpda44v
---

# ADR-tmphed5u: mantle's documentation is documents of its record, which mantle publishes

## Context

How to change a page was written in the comments of each template, and why in
four decisions. Someone with a site to change had nowhere to start. The owner
asked for a guide kept on mantle's record and published by mantle where people
will find it.

luria's record already keeps its documentation this way: `DOC` documents, each
naming the file it is published at. mantle lays them out (`files`, the
`documents` layout) and gives a site a Docs part (`docs`), and used neither
for itself.

## Decision

1. **Documentation is the `DOC` scheme**, in `record/docs.d/`. Each document's
   `path` is the file mantle writes. [DOC-001](../docs.d/DOC-001.md) is the map, `docs/README.md`, and
   lists every guide. Codes are numbered as they are filed, so a link to a guide is
   fixed from the start.
2. **mantle's site has a Docs part**, opening on the map. The site still opens
   on the README.
3. **A guide is linked from where its reader is.** For
   [DOC-002](../docs.d/DOC-002.md), changing a page, that is the README, the top of every template
   mantle ships (and so of every copy), the comment on `templates` in
   `views.yaml`, and what the build says when it refuses a template.
4. **A guide is held to the code where a test can do it.** `tests/guide.test.js`
   fails when `"mantle"` exports a name [DOC-002](../docs.d/DOC-002.md) doesn't mention, when a page's
   template is missing from its table, and when an example wouldn't pass the
   build's check.
5. **A guide is followed before it is filed**, on a new record, with its own
   commands and examples. It is retired by deleting it.

## Alternatives considered

- **A page under `docs/` written by hand.** Readable on GitHub, and outside the
  record: not searched, not linked both ways, and not on the site.
- **A section of the README.** It is the longest file in the repository for a
  reader to cross already, and is mostly for people working on mantle.
- **An SOP.** Those are steps for work on this project. A guide is for people
  who use it.

## Consequences

- Following the guide on a new record found three faults: an example that
  lacked an import, a React stack where a site's own page used a name that
  isn't there, since those pages were rendered before they were checked, and a
  `default` in `views.yaml` that set only `columns` leaving every list unable
  to open. All three are fixed with this.
- `docs/README.md` is now generated. Edit [DOC-001](../docs.d/DOC-001.md).
