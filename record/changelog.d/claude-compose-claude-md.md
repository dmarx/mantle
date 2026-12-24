### Added

- `scripts/publish.mjs` writes the markdown files a record's `views.yaml`
  binds under `files` ([ADR-025](record/decisions.d/ADR-025.md)), from the data make_data builds. `--check`
  fails on a stale file. `--parity` compares below each side's
  `GENERATED` stamp, against a file luria still writes.
- The `composition` layout (`src/core/compose.js`) walks a passage tree
  down `parts:`: heading at depth, body, the named query's result, then
  parts. A missing part, an undefined query and a cycle are refused by name.
- `src/core/references.js` writes a source's references for the output
  file: relative links rebased, wikilinks and bare codes linked, unresolved
  ones left as written, code spans untouched.
- views.yaml's `files` and `queries` (`mantle/publication.py`), resolved
  into the manifest's `publication`. record-meta.json carries `generated`,
  the files luria writes, for the `generated` query.
