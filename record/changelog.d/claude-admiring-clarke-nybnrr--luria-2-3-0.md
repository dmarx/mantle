### Changed

- mantle runs on luria 2.3.0. The record declares what its statuses mean: a `citable` and an `undecided` group per scheme, `pending: undecided`, and the citation check as its own `retired-citations` pattern. The `active` and `retires_on` keys 2.3.0 refuses are gone.
- `record_meta` reads a sourced vocabulary's label and blurb as luria hands them. luria 2.3.0 reads them off the scheme, so mantle no longer does.
