### Added

- A site can keep its documentation apart from its record. views.yaml
  `docs` names a scheme whose documents are the docs, and a `home` among
  them.
  - The site then opens on that home page, and the nav gets **Docs** and
    **Record** parts, marking the one the reader is in.
  - A docs page reads as a page, without facts or relations.
  - The Record's lists leave the docs out.
  - With `docs.source_url`, a link in a docs page to a file the site does
    not publish (a source file, a generated page) opens where the
    repository shows it, read from the page's source.
  - The record's lists are still at `#/list`.
  - `scripts/check-site.mjs` opens the docs home and the lists both.
