### Added

- A graph page, `#/explore`: the record in strata-g, to draw, expand and query,
  from this site alone and loaded only when it is opened ([ADR-029](record/decisions.d/ADR-029.md)).
  `#/explore/doc/ADR-001` opens on that document, and each document's page links
  to its own. A site has one when its build is given a strata-g build, through the
  action's `strata-g` input or `STRATA_G`.
- `data/luria.yaml`: the record's configuration as it was built.

### Fixed

- `scripts/serve.mjs` sends stylesheets, fonts and SVG with their own types. A
  browser ignored any stylesheet it served.
