### Added

- A `configuration-reference` file binding in `views.yaml` writes luria's
  configuration reference from the facts luria exports in its own tree: the
  schema's sections and rows, each with the passage of luria's record that
  describes it, every passage's links rebased to the page. An export that
  carries no such facts is refused by name. `publish.mjs --parity` matches
  the page luria writes byte for byte.
