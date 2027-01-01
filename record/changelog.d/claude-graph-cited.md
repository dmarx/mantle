### Added

- `graph` under `manuscripts`, or on an entry of `pages`, in `views.yaml` draws
  a graph beside each chapter or page of the documents it cites and the links
  among them, prose citations included. `true` takes the site's settings, and a
  mapping gives the keys that differ. Off unless given ([ADR-029](record/decisions.d/ADR-029.md) v8).

### Fixed

- The caption under a graph no longer says documents were removed while the
  graph is still loading.
