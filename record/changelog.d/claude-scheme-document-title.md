### Fixed

- The generated-files list names a `scheme-document` binding by its
  scheme's title. It printed "the [object Object] document", because the
  binding carries its scheme resolved (`{prefix, dir, ...}`), not a prefix.
