### Changed

- [ADR-016](record/decisions.d/ADR-016.md) v2: how a field's values look is set on the field. views.yaml's
  optional `fields` gives each field a `display` (`pill` or `text`) and, for
  pills, `colors` rules and a `palette` (inline, or named under `palettes`).
  A value no rule colours takes a palette colour picked from the value
  itself, so new tags need no configuration. It applies wherever the field
  is shown, including a document's facts. The manifest's per-view `pills`
  becomes `display`.
