### Added

- A value page may expand over a field its scheme groups by that no
  vocabulary declares (an axis, or a plain `tags`): it is open, its values
  are the ones the documents hold, as luria grouped it.
- A publication with no `default:` list view gets one (code, title and
  status), so a record that binds only files still has a site.

### Changed

- A value page links back to the index the publication binds for its
  scheme (its `scheme-index` binding) when there is one. luria 3.0 writes
  no index and names none (luria ADR-171).
- The `generated` query lists only what luria still writes: a scheme it
  renders, a chain page it writes, and a journal's books no binding here
  writes instead. Before, a scheme without `output` was listed as a luria
  index, and a journal mantle binds was listed twice.
- `record-meta.json` is read from luria 3.0 as well as 2.x: no value view,
  and no chain or pattern page, reads as none.

### Fixed

- A relative link rebased between two files in the same directory keeps
  the spelling its author wrote, where it was re-derived before
  (`../../docs/x.md` read as `../x.md`).
