### Added

- A passage's query can be `select: sql`. The SQL runs over the record's
  tables, and its rows are laid out as a `table`, a `list`, or `sections`
  grouped by a column, which nest through `then` ([ADR-026](record/decisions.d/ADR-026.md)). `:term` stands
  for the page's term, and `:group(SCHEME.group)` for the statuses a group
  declares.
- A composition can be laid out once per term of a vocabulary (`each:`),
  each page from a fixed root or from the term's own document
  (`root: term`). Its passages can also carry `preface:` passages and fill
  `{term.label}`.
- `pages:` in views.yaml puts a composition on the site at `#/page/NAME`
  (or `#/page/NAME/TERM`), with no markdown file. The site build lays it
  out, and the views index lists it under "Pages".
- A `sql` query can read `terms` (every vocabulary's terms, in order) and
  the record's own `tables:`, named SQL shared by several queries.
