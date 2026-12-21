### Changed

- Pills are the site's configuration ([ADR-016](record/decisions.d/ADR-016.md), superseding [ADR-014](record/decisions.d/ADR-014.md)'s
  tones). views.yaml's optional `pills` maps a field to rules that pick
  values by the record's group or by the values themselves, each with a CSS
  colour and an optional label; the first match wins. Without `pills`, a
  site has no pills and the build doesn't complain. The manifest carries
  `pills` per view instead of a `tone` on each filter value, and the page
  pills only the fields the site configured.
