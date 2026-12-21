### Changed

- The record moves to luria 2.3.0 (LU-ADR-167), where no status word means
  anything by itself. `luria.yaml` declares `citable` and `undecided`
  status groups, `pending: undecided`, and the `retired-citations` pattern,
  which reports the same 47 citations the built-in check did. `active:` and
  `retires_on:` are gone. RETRO and POSTMORTEM `Draft` is now `undecided`.
- ADR-014 v2: `record_meta` reports the status groups each value is in,
  and views.yaml's `tones` maps groups to pill colours. A tone or a group
  the record lacks is refused by name. The build pins `luria==2.3.0`.
