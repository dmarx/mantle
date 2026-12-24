### Changed

- mantle runs on luria 2.5.0. A record can now declare a chain with no
  `output:`, and the site still shows the chain. luria 2.3.0 refused such a
  chain, so the site build failed on it.
- The site's list of lines and outlines no longer has a "luria writes it to"
  column. A record need not commit a markdown copy of a view, and nucleation
  commits none, so the column showed blanks and deleted paths.
