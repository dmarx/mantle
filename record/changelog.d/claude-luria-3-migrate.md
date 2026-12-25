### Changed

- mantle pins luria 3.0.0 (was 2.5.0). The site action and `publish` export a record with it when the record names no luria of its own.
- mantle's own record is on luria 3.0. `luria upgrade publication` bound its five scheme indexes in `views.yaml`, deleted `paths.reports`, and deleted the three 2.x status reports. The Docs workflow's generate job now runs this checkout's `publish` action after `luria index`, and commits what it writes.
