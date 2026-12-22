### Added

- Term indexes: a field named in views.yaml's `terms` gets a page per
  value listing every document that carries it, whatever its kind
  (`#/terms/<field>/<value>`). A document's values link to them.

### Fixed

- A list's summaries render their links instead of showing raw markdown.
