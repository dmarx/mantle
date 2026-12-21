### Added

- Search on the record site: by meaning (Blink8M) and by keyword (BM25),
  built by the Pages workflow.
- A Test workflow running pytest and vitest on every pull request.

### Changed

- mantle's code moved out of `experiments/`: the page is `src/`, the build
  is the `mantle` Python package (`pyproject.toml`), and
  `scripts/build-site.sh` builds the site. `experiments/` keeps what the
  spikes measured.
