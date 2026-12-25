### Added

- A publication's SQL can read two more tables. `groups` has one row for
  each value of each group a scheme declares on a field (`scheme`,
  `field`, `name`, `value`), so a single query can select every scheme's
  undecided documents in that scheme's own words. `citations` holds the
  export's citation sites (`path`, `line`, `code`, `resolves`, `excused`),
  so a query can count what cites a document.
- A passage's `query:` may name a list of queries, laid out in order after
  its body: for example a report's count, then its rows.

### Fixed

- The record meta reads luria 3.0, which has no `paths.reports`. A
  bootloader's generated-files list names the status reports only where
  luria still writes them.

Together these let luria's pending-decisions report be a composition of
the record's own passage and SQL (luria ADR-171).
