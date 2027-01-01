### Added

- `palette` in `views.yaml` can name one of pyplot's qualitative palettes
  (`tab10`, `Set2`, `Dark2`...), `tableau10`, or `distinct`, colours made up
  as far apart as they go ([ADR-035](record/decisions.d/ADR-035.md)).

### Changed

- Each kind of document, or value of a vocabulary, that takes its colour from
  a palette has one of its own, assigned in the record's order, so a new one
  needs no configuration. They were picked by hash and could share, so pills
  with a `palette` change colour once.
