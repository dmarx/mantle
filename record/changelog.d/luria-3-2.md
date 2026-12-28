### Changed

- mantle runs luria 3.2.0, and pins it everywhere it installs luria: the
  package, the docs workflow's installs, and its luria actions, which were
  on `@main`. Unpinned, the next run would have installed 3.2.0, which
  refuses this record's `code.globs`, before anyone had upgraded it.
- `luria.yaml` binds its text checks through bundles and roles
  (`luria upgrade check-bundles`, [LU-ADR-182](https://github.com/dmarx/luria/blob/main/record/decisions.d/ADR-182.md)). The workflow files are
  now read for citations, so `pages.yml`'s citations of [ADR-015](record/decisions.d/ADR-015.md) join
  the `retired-citations` report.
