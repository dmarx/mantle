### Added

- `publish/action.yml`, a composite action that writes (`mode: write`) or
  checks (`mode: check`) the markdown files a record's views.yaml binds,
  with the luria the record runs. It builds only the export, record-meta
  and the Parquet those files need: no search index and no page.

### Changed

- The `generated` query lists the files the publication itself writes,
  after luria's views, so a file that moves from luria to mantle stays on
  the list.
