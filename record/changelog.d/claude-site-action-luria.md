### Added

- The site action takes `luria`: a pip spec for the luria to export the
  record with, installed from the record's root after mantle. For example
  `-e .` for luria's own record, or a version pin. A record that runs a
  newer luria than mantle's pin is then exported by its own luria, not
  mantle's.
- views.yaml `title` names the site. Without it the site takes the
  record's title: luria's `site.title` before luria 3.0, which has no
  `site:`, and the repository's name after.
