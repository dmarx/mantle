### Added

- A `journal-book` file binding in `views.yaml` writes a journal's books and
  its index into the directory `output` names: one book per period of the
  journal's `granularity`, its entries oldest first and its contents
  linking each heading's slug, and an index with the current book's entries
  newest first, then the shelf. It is the page luria's `index` writes for a
  journal, so a record can move its journals to mantle (luria ADR-171). The
  binding owns its directory and sweeps a book no entry fills.
  `publish.mjs --parity` matches all 6 of luria's devlog files and all 12 of
  nucleation's journal files byte for byte below the stamp.
- `record-meta.json` describes each journal (`journals`): its title, blurb,
  granularity, entry directory and output. `make_data` writes
  `journal.entries.parquet` with the entries of each bound journal, and of
  no other.

### Fixed

- A code inside an HTML comment is no longer linked when a file is
  rebased: a directive in a comment (`<!-- inactive-ok: ADR-010 -->`) names
  a code, it does not cite it.
