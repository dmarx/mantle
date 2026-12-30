### Added

- `max_nodes` can be listed in `controls` under `graph` in `views.yaml`. A reader
  then gets a "Documents shown" slider on a graph that leaves some linked
  documents out, up to all of them. Not offered unless listed ([ADR-029](record/decisions.d/ADR-029.md) v4).
- `max_nodes: 0` is no cutoff: a graph opens with every linked document.
