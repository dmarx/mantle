### Changed

- A default hidden field (views.yaml's `default.document.hide`) that a scheme lacks is skipped without a warning, since hiding it changes nothing; a default hidden field no scheme has is refused by name ([ADR-017](record/decisions.d/ADR-017.md) version 3).
