### Added

- A `lines` layout for `select: sql` queries: each row is its own line,
  with no bullet, so a recursive query can indent, nest and head its rows.
- A `tree` layout: rows that are a tree's edges, walked depth-first, a node
  met again laid out by `again` without its subtree, so a reply thread or a
  cycle reads once.
- A `held` table every `select: sql` query can read: each relation from
  either side, as chains and patterns read it, so a query never copies the
  record's converses.
- `:vocabulary` in a query's SQL: the vocabulary of the page's term, so one
  query serves the pages of two vocabularies.
- `site:` in views.yaml, the published site's URL: in a file, a link to
  one of the site's routes (`#/page/...`) is written against it, so a
  composition bound both as a page and as a file links the same pages.

### Changed

- A publication's `tables:` are created as tables, each once, rather than
  as views evaluated again by every query that reads them.
