### Added

- A passage with `heading: false` has no heading of its own, and its
  prefaces and parts are laid out at its own depth. This is for a page
  whose top is not a heading, such as a README that opens on a logo and a
  badge and then gives its own `# Title` in its body.
- A relative `src` or `href` in an HTML tag in a passage, such as a
  README's centred `<img>`, is rebased like a markdown link. It is written
  in the source's frame and read from the output's.
