### Added

- views.yaml's `search: {fields: [...]}` names the fields search reads, by meaning and by keyword, between a document's title and its body ([ADR-021](record/decisions.d/ADR-021.md)). Without it search reads `summary`, as before. A field no scheme declares and no document carries is refused by name.
