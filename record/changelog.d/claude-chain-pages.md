### Added

- A `chain` file binding in `views.yaml` writes a chain's lines, and an
  `outline` binding writes the outline of one or more patterns. They run the
  same query and layout as the site's graph routes. The chain or pattern is
  the one luria.yaml declares, and the page goes where the binding's
  `output` says. On nucleation, `publish.mjs --parity` matches luria's five
  chain pages and its outline page byte for byte, except for the two lines
  of a cycle (below). It matches all four of `examples/argument-map`'s pages.

### Changed

- A chain step that no root reaches, because it is in a loop, is now laid
  out flat, after its line's other steps in code order, and marked "in a
  loop, so no step of it comes first". It used to be indented by a depth
  that meant nothing. luria's lint already reports the loop.
