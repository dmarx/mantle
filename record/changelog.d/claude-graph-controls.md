### Added

- `controls` under `graph` in `views.yaml`: sliders a reader gets in an Options
  menu on a document's graph, any of `label_length`, `node_size`, `edge_width`,
  `edge_opacity` and `edge_curvature`. None by default ([ADR-029](../decisions.d/ADR-029.md) v2).

### Changed

- The graph on a document's page is arranged by strata-g's viewer, and mantle's
  own layout is removed. Long labels no longer run into each other.
