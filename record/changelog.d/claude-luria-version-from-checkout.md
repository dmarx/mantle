### Fixed

- The site action fetches the history of a shallow checkout before installing
  luria from it (`luria: -e .` or a path). luria reads its version from the
  checkout's tags as it installs, so without them the build stamp said
  `0.1.dev1+g…`. A record's workflow no longer needs `fetch-depth: 0` for it.
