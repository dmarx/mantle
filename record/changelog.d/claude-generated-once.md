### Fixed

- The `generated` query lists a page a `views.yaml` binding writes once, as
  that binding. A scheme read as one page, the record description and the
  configuration reference were listed twice once they were bound: once as
  the page luria wrote, and once as the binding. A `scheme-document`,
  `record-description` or `configuration-reference` binding is named in
  the page's own words ("the Design principles document mantle writes").
- `.gitignore` ignores `node_modules` as a link as well as a directory. A
  symlinked `node_modules` committed by mistake breaks the published
  action: a runner cannot unpack a link to a path it does not have.
