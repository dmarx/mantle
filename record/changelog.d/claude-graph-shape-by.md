### Added

- `shape_by` under `graph` in `views.yaml`: fields a reader can pick from under
  "Shape by" in a document's graph. Each value of the field has its own shape
  and colour, a node wears one for every value it holds, and a key names them.
  None by default ([ADR-029](record/decisions.d/ADR-029.md) v3).
