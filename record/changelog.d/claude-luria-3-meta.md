### Fixed

- `record-meta.json`'s `generated` is read off luria's config rather than
  luria 2.x's view record (`luria.views`), which luria 3.0 removes with
  its renderers (luria ADR-171). On a 2.x record it says what that record
  said, field for field; on a 3.0 record it no longer fails to import.
