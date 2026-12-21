### Changed

- [ADR-017](record/decisions.d/ADR-017.md): the document page's header line and facts are bound per scheme
  in views.yaml's `document` (`header`, single-valued fields only; `hide`),
  merged like the list views. The page names no field beyond code, title
  and number. mantle's views.yaml binds `header: [status, date]` and
  `hide: [version]`, so its pages are unchanged.
