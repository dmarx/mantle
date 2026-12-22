### Added

- mantle's GitHub Action (`action.yml`, [ADR-018](record/decisions.d/ADR-018.md)) is on `main`: any record's Pages workflow builds its site with `uses: dmarx/mantle@REF`. It was built in a session whose pull request into `main` never merged, while nucleation already deployed with it from that branch.
- Term indexes ([ADR-019](record/decisions.d/ADR-019.md)): views.yaml's `terms` gives a many-valued field a page per value. On a document's page, an indexed field links each value to its page, and keeps the pills the site configured for the field.
- Decision tags are TAG documents ([ADR-020](record/decisions.d/ADR-020.md)): the `adr-tags` vocabulary is read off them, and a TAG's page says which term it defines.

### Changed

- The other session numbered its decisions [ADR-014](record/decisions.d/ADR-014.md) to [ADR-016](record/decisions.d/ADR-016.md), which `main` had already used, so they are filed as [ADR-018](record/decisions.d/ADR-018.md) to [ADR-020](record/decisions.d/ADR-020.md), and every citation on that side follows.
- A term page's title ends with the site's own title, not a hard-coded "mantle".
