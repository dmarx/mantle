### Fixed

- A chain or pattern page reads a field's declared `default` where a document
  leaves the field out, as luria does. Before, a pattern such as
  `(c:CLAIM {retention: 'unreviewed'})` matched only the documents that wrote
  the value, and a chain's `invariant` ignored the default. Facets already
  read it, and a field left empty (`form:`) now counts as left out there too
  ([dmarx/luria#410](https://github.com/dmarx/luria/issues/410)).
