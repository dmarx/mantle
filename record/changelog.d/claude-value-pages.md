### Added

- A `value-page` file binding in `views.yaml` writes one markdown file per
  value of `each: SCHEME.field`: the value's label and blurb, its count, and
  the documents holding it as the scheme's index rows. It is the page
  luria's `luria:scheme-value.md.j2` view writes, so a record can move such
  a view from `luria.yaml` to mantle (luria ADR-171). `publish.mjs --parity`
  matches luria's 16 value pages byte for byte below the stamp.
- `record-meta.json` gives each scheme its `dir`, `index` and `successor`
  field, and each vocabulary field its `about` (the vocabulary's own label
  and blurb, or null).
