### Changed

- The record site on GitHub Pages is built by mantle's duckdb-views
  pipeline instead of luria's Quartz action: a list per scheme and every
  document with its links. It has no search yet, and says so; the devlog
  books and reports under `docs/` are not published on it.

### Fixed

- duckdb-views: a record with a declared scheme that has no documents no
  longer crashes the data build.
