### Added

- A `value-page` binding owns the directory its pages land in. `publish`
  removes a page there that it no longer writes, such as a retired value's
  page or a hand-written file. Under `--check` and `--parity` it reports
  that page as stale instead. A binding whose `{term}` is in a directory
  name, not the file name, is refused: such a binding would own no single
  directory.
