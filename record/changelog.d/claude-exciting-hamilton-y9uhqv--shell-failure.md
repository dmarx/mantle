### Fixed

- When the page's script can't load or throws before rendering, the page
  says so ("This page couldn't start: app.js did not load…") and sets
  render state `error` with the reason, instead of a blank page stuck at
  `loading` ([DP-007](docs/design-principles.md#dp-7)).
