### Added

- A `scheme-index` file binding in `views.yaml` writes a scheme's index page
  as `luria index` does: the scheme's README.stub (or luria's default page),
  a block per grouped field (the axis's values with their documents, every
  other field's values as counts), the status legend, and every document's
  row. A value is linked to its page where luria's view or the publication's
  own `value-page` binding writes one. `publish.mjs --parity` matches
  luria's 2 index pages and nucleation's 17 byte for byte.
- `record-meta.json` gives each scheme its `render`, `stub`, `axis`,
  `grouped` fields, status `legend` and `value_pages`.
