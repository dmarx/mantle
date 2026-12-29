### Added

- `shape_by` under `graph` in `views.yaml`: fields a reader can pick from under
  "Shape by" in a document's graph. Each value of the field has its own shape
  and colour, a node wears one for every value it holds, and a key names them.
  None by default ([ADR-029](record/decisions.d/ADR-029.md) v3).
- `legend` under `graph`: the key under a document's graph, which says what its
  colours and shapes mean. Shown by default; `false` turns it off, `fields`
  picks what it lists, and `labels`, `names` and `self` rename what it says.
