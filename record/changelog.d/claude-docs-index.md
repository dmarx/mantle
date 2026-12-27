### Added

- A `docs-index` layout: a page listing every page the publication's
  other bindings write, each linked from where the index lands and
  described from the record (a scheme's or journal's `title` and `blurb`).
  An optional `stub:` holds the prose around the list, which goes where
  `{views}` is. luria's `init` binds it in place of the `docs/README.md`
  it scaffolded by hand and nothing kept in step (luria ADR-180).

### Fixed

- The record meta reads a luria with no `record_doc` or `config_doc`
  (once luria retires `paths.docs`), and the `generated` query then lists
  each page by its binding alone.
