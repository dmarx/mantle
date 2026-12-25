### Added

- A `documents` binding writes every document of one scheme to the file
  that document's own `path:` names (or the field the binding's `field:`
  names). Each is laid out as a composition rooted at itself. A reference
  to such a document, whether a code or a link to its source, lands on the
  written file from every file mantle writes. Two documents written to one
  file, and a path outside the record, are refused by name. This lets a
  record's hand-written docs (a README, a how-to) be documents of the
  record and still be read where they always were.

### Fixed

- A link whose label is a code span, such as
  ``[`luria lint`](cli.md#luria-lint)``, is rebased like any other link.
  The code span used to hide the link's target, which was then written
  unchanged into a file in another directory.
