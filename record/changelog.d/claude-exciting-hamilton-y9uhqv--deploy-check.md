### Added

- [ADR-015](record/decisions.d/ADR-015.md) (Proposed): a mantle site has one publisher, a GitHub Actions
  workflow, and a deploy isn't done until the published site renders.
  `scripts/check-site.mjs --url` opens a site's views, a list, a document and
  a search in Chromium. The Pages workflow's new `verify` job runs it on
  every deploy.
