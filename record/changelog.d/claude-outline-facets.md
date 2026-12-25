### Fixed

- A pattern's `facet_by` values are exported whether or not luria names a
  page for it. On luria 3.0 no pattern has an `output` (luria ADR-171), so
  an outline written for a views.yaml `outline` binding showed only each
  row's status. On nucleation's `docs/arguments-by-conclusion.md` that
  meant every row's role and form went missing.
