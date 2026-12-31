# Changelog

Assembled from `record/changelog.d/` fragments by `luria collect` — never hand-edited.

### Added

- mantle is a GitHub Action (`uses: dmarx/mantle@REF`) that builds any luria
  record's site; this record's Pages workflow uses it too.

### Added

- Conventions adopted from strata-g, where the owner already runs them:
  - CI job bodies as make targets, docs-only filtering and artifact
    retention ([ADR-006](record/decisions.d/ADR-006.md));
  - framework-free logic modules, declared render state for browser tests,
    and separate rules for byte and time budgets ([ADR-007](record/decisions.d/ADR-007.md));
  - crash boundaries, optional engines behind a probe, and honest fetching
    ([ADR-008](record/decisions.d/ADR-008.md));
  - a sanitizing `<mantle-doc>` custom element, accessibility rules, and a
    shell that reports its version ([ADR-009](record/decisions.d/ADR-009.md)).

### Fixed

- duckdb-views spike: a data file the server would not serve was reported as
  "Failed to open file", then on every later visit as "No files found that
  match the pattern". Now the page says which file, and what the server
  answered (HTTP 404), and it re-registers the file so a retry works once
  the data is back.

### Changed

- mantle runs on luria 2.3.0. The record declares what its statuses mean: a `citable` and an `undecided` group per scheme, `pending: undecided`, and the citation check as its own `retired-citations` pattern. The `active` and `retires_on` keys 2.3.0 refuses are gone.
- `record_meta` reads a sourced vocabulary's label and blurb as luria hands them. luria 2.3.0 reads them off the scheme, so mantle no longer does.

### Added

- Search on the record site: by meaning (Blink8M) and by keyword (BM25),
  built by the Pages workflow.
- A Test workflow running pytest and vitest on every pull request.

### Changed

- mantle's code moved out of `experiments/`: the page is `src/`, the build
  is the `mantle` Python package (`pyproject.toml`), and
  `scripts/build-site.sh` builds the site. `experiments/` keeps what the
  spikes measured.

### Changed

- The record site on GitHub Pages is built by mantle's duckdb-views
  pipeline instead of luria's Quartz action: a list per scheme and every
  document with its links. It has no search yet, and says so; the devlog
  books and reports under `docs/` are not published on it.

### Fixed

- duckdb-views: a record with a declared scheme that has no documents no
  longer crashes the data build.

### Changed

- Units of work ([ADR-005](record/decisions.d/ADR-005.md)) merge into a session pull request instead of
  stacking into `main`. Each unit's pull request is squash-merged into the
  session branch, and the owner reviews the session as one commit per unit,
  merged with a merge commit. A convention already in use in a sibling
  project counts as applied. Steps: [SOP-002](record/procedures.d/SOP-002.md).

### Changed

- A vocabulary sourced from a scheme takes its label and blurb from that
  scheme when it declares none, so `source: TAG` alone is a whole entry.

### Added

- A term from a vocabulary sourced from a scheme links to the document
  that defines it, and that document links back to the term's page.
- This record's decision tags are TAG documents, one per tag.

### Documentation

- Spikes in `experiments/`, each with its method, results and costs in its
  README; nothing in them is released:
  - `duckdb-views`: every list, document and graph page of a record
    rendered on demand in the browser by DuckDB-WASM over sharded Parquet,
    with a bounded payload per page, from a views config resolved against
    the record;
  - `static-search`: search over record bodies by meaning (Blink8M, a
    static int8 model, IVF-indexed) and by keyword (BM25, indexed in Node
    by the code that queries it).
- [ADR-010](record/decisions.d/ADR-010.md) (Proposed): a view is a query and a layout, and mantle runs both,
  on demand in the browser and to write committed pages. luria's chains
  and pattern outlines compile to SQL and reproduce its pages.

### Changed

- A term's page shows the term's definition, from the document defining
  it when there is one, above the documents filed under it.

### Added

- Term indexes: a field named in views.yaml's `terms` gets a page per
  value listing every document that carries it, whatever its kind
  (`#/terms/<field>/<value>`). A document's values link to them.

### Fixed

- A list's summaries render their links instead of showing raw markdown.

### Added

- A Luria record for mantle: `luria.yaml`, the decisions, principles,
  changelog and devlog directories, and the Docs and Pages workflows from
  Luria's template, with `architecture` and `product` decision tags.
- Retrospectives, adopted from nucleation ([ADR-002](record/decisions.d/ADR-002.md)): RETRO and POSTMORTEM
  schemes, devlog notes tagged `retro`, earmarks, and triggers the assistant
  checks when a batch closes. nucleation's decisions are citable as `NU-…`.
- Standard operating procedures ([ADR-003](record/decisions.d/ADR-003.md)): an SOP scheme in
  `record/procedures.d/` for step-by-step processes, scaffolded with
  purpose, preconditions, checked steps, done-when and pitfalls, and linked
  to the decisions it carries out. [SOP-001](record/procedures.d/SOP-001.md): closing a batch of work.
- Principles [DP-007](docs/design-principles.md#dp-7) to [DP-014](docs/design-principles.md#dp-14), adopted from strata-g, nucleation and luria
  and restated for mantle; strata-g added as the `SG` remote.
- How the assistant works with the owner ([ADR-004](record/decisions.d/ADR-004.md)) and units of work
  ([ADR-005](record/decisions.d/ADR-005.md)), adopted from nucleation's and strata-g's practice.

### Documentation

- [ADR-001](record/decisions.d/ADR-001.md) (Proposed): mantle publishes a markdown tree described by a
  manifest, rendered in the visitor's browser, with its requirements drawn
  from the CI history of Quartz-published Luria records.

### Changed

- A document page lists its links under how each reads from that document:
  an inbound `extends` appears as "Extended by", the converse the record
  declares, beside the document's own relations (luria ADR-174). Only a link
  whose relation declares no converse stays under "Linked from".
- `links.<k>.parquet` carries `reading` and `label` for every row, and the
  record server's `links` tool returns each link's `reading`.

### Added

- A `chain` file binding in `views.yaml` writes a chain's lines, and an
  `outline` binding writes the outline of one or more patterns. They run the
  same query and layout as the site's graph routes. The chain or pattern is
  the one luria.yaml declares, and the page goes where the binding's
  `output` says. On nucleation, `publish.mjs --parity` matches luria's five
  chain pages and its outline page byte for byte, except for the two lines
  of a cycle (below). It matches all four of `examples/argument-map`'s pages.

### Changed

- A chain step that no root reaches, because it is in a loop, is now laid
  out flat, after its line's other steps in code order, and marked "in a
  loop, so no step of it comes first". It used to be indented by a depth
  that meant nothing. luria's lint already reports the loop.

### Fixed

- A file mantle writes links a bare code that sits inside brackets (`[rests_on DP-001]`, `[DP-001]`), as luria's `link --fix` does. It used to leave the code before a `]` bare, so on nucleation's line and work pages every relation summary ended in a bare code, which gave 7,811 `luria lint` findings. A reference definition's label (`[DP-001]: url`) stays as written.
- `tests/reference-vectors.json` holds mantle's rebase and luria's linker to the same cases, one test on each side.

### Added

- `scripts/publish.mjs` writes the markdown files a record's `views.yaml`
  binds under `files` ([ADR-025](record/decisions.d/ADR-025.md)), from the data make_data builds. `--check`
  fails on a stale file. `--parity` compares below each side's
  `GENERATED` stamp, against a file luria still writes.
- The `composition` layout (`src/core/compose.js`) walks a passage tree
  down `parts:`: heading at depth, body, the named query's result, then
  parts. A missing part, an undefined query and a cycle are refused by name.
- `src/core/references.js` writes a source's references for the output
  file: relative links rebased, wikilinks and bare codes linked, unresolved
  ones left as written, code spans untouched.
- views.yaml's `files` and `queries` (`mantle/publication.py`), resolved
  into the manifest's `publication`. record-meta.json carries `generated`,
  the files luria writes, for the `generated` query.

### Added

- A `configuration-reference` file binding in `views.yaml` writes luria's
  configuration reference from the facts luria exports in its own tree: the
  schema's sections and rows, each with the passage of luria's record that
  describes it, every passage's links rebased to the page. An export that
  carries no such facts is refused by name. `publish.mjs --parity` matches
  the page luria writes byte for byte.

### Added

- A document's page draws the document among what it is linked to, with
  strata-g's viewer. A click opens a document. `graph` in `views.yaml`, for the
  site or for one scheme, sets how many documents it shows, which relations
  count, and which fields give a node its label, hover text, colour and size;
  `graph: false` draws none ([ADR-029](record/decisions.d/ADR-029.md)).

### Added

- A `docs-index` layout: a page listing every page the publication's
  other bindings write, each linked from where the index lands and
  described from the record (a scheme's or journal's `title` and `blurb`).
  An optional `stub:` holds the prose around the list, which goes where
  `{views}` is. luria's `init` binds it in place of the `docs/README.md`
  it scaffolded by hand and nothing kept in step (luria ADR-180).

### Fixed

- The record meta reads a luria with no `record_doc` or `config_doc`
  (once luria retires `paths.docs`), and the `generated` query then lists
  each page by its binding alone.

### Changed

- [ADR-004](record/decisions.d/ADR-004.md) v2 adds "When the owner acts". A step only the owner can take is
  given with the place, the control, the value, and the wrong value beside
  it, or as ordered commands, with why the session can't take it. Its
  result is checked once the owner says it's done. It carries out
  [RETRO-001](record/retrospectives.d/RETRO-001.md)'s first recommendation, after [POSTMORTEM-001](record/postmortems.d/POSTMORTEM-001.md). CLAUDE.md's map
  gets the matching bullet.

### Fixed

- A document page's side panel (links, linked from, explore) scrolls on its own when it is taller than the window, so a long list of links can be read without first reaching the end of the text.

### Changed

- While a page is on its way, the dot beside the site's name turns into a spinning ring (after 150 ms, so a quick page shows none; a still ring where the reader asks for reduced motion).

### Fixed

- A failed download of the search index, which starts in the background when the search box is focused, no longer empties the page being read with "This page could not be shown".
- A file that failed to download once is fetched again the next time it is needed, rather than failing every page that needs it until a reload.
- A page the reader left before it finished no longer shows its failure on the page they went to.

### Changed

- Where a document is named by its code and title together (a document page's links, search results, term pages, a list with a code column), only the code is a link; the title is plain text beside it ([DP-016](docs/design-principles.md#dp-16)).

### Added

- [ADR-015](record/decisions.d/ADR-015.md) (Proposed): a mantle site has one publisher, a GitHub Actions
  workflow, and a deploy isn't done until the published site renders.
  `scripts/check-site.mjs --url` opens a site's views, a list, a document and
  a search in Chromium. The Pages workflow's new `verify` job runs it on
  every deploy.

### Changed

- The page has a design: one set of colour and type tokens for light and
  dark, a header with a wordmark, Browse as cards, lists with clamped text
  and filter values as pills, and documents in a reading column with their
  links in a sidebar. Experimental: the pull request is the proposal.

### Changed

- [ADR-017](record/decisions.d/ADR-017.md): the document page's header line and facts are bound per scheme
  in views.yaml's `document` (`header`, single-valued fields only; `hide`),
  merged like the list views. The page names no field beyond code, title
  and number. mantle's views.yaml binds `header: [status, date]` and
  `hide: [version]`, so its pages are unchanged.

### Changed

- [ADR-016](record/decisions.d/ADR-016.md) v2: how a field's values look is set on the field. views.yaml's
  optional `fields` gives each field a `display` (`pill` or `text`) and, for
  pills, `colors` rules and a `palette` (inline, or named under `palettes`).
  A value no rule colours takes a palette colour picked from the value
  itself, so new tags need no configuration. It applies wherever the field
  is shown, including a document's facts. The manifest's per-view `pills`
  becomes `display`.

### Changed

- A document page's facts never show `formerly`, the temporary codes a document was filed under before it was numbered ([ADR-017](record/decisions.d/ADR-017.md) version 4).

### Added

- mantle's GitHub Action (`action.yml`, [ADR-018](record/decisions.d/ADR-018.md)) is on `main`: any record's Pages workflow builds its site with `uses: dmarx/mantle@REF`. It was built in a session whose pull request into `main` never merged, while nucleation already deployed with it from that branch.
- Term indexes ([ADR-019](record/decisions.d/ADR-019.md)): views.yaml's `terms` gives a many-valued field a page per value. On a document's page, an indexed field links each value to its page, and keeps the pills the site configured for the field.
- Decision tags are TAG documents ([ADR-020](record/decisions.d/ADR-020.md)): the `adr-tags` vocabulary is read off them, and a TAG's page says which term it defines.

### Changed

- The other session numbered its decisions [ADR-014](record/decisions.d/ADR-014.md) to [ADR-016](record/decisions.d/ADR-016.md), which `main` had already used, so they are filed as [ADR-018](record/decisions.d/ADR-018.md) to [ADR-020](record/decisions.d/ADR-020.md), and every citation on that side follows.
- A term page's title ends with the site's own title, not a hard-coded "mantle".

### Changed

- The record moves to luria 2.3.0 ([LU-ADR-167](https://github.com/dmarx/luria/blob/main/record/decisions.d/ADR-167.md)), where no status word means
  anything by itself. `luria.yaml` declares `citable` and `undecided`
  status groups, `pending: undecided`, and the `retired-citations` pattern,
  which reports the same 47 citations the built-in check did. `active:` and
  `retires_on:` are gone. RETRO and POSTMORTEM `Draft` is now `undecided`.
- [ADR-014](record/decisions.d/ADR-014.md) v2: `record_meta` reports the status groups each value is in,
  and views.yaml's `tones` maps groups to pill colours. A tone or a group
  the record lacks is refused by name. The build pins `luria==2.3.0`.

### Added

- Manuscripts: `views.yaml`'s `manuscripts` publishes a folder of works, one folder each, its numbered markdown files the chapters. Each chapter is a page rendered like a body, the works are listed on Browse, a work's term page links to it, and every document page lists the chapters that cite it ([ADR-023](record/decisions.d/ADR-023.md)).

### Changed

- Pills are the site's configuration ([ADR-016](record/decisions.d/ADR-016.md), superseding [ADR-014](record/decisions.d/ADR-014.md)'s
  tones). views.yaml's optional `pills` maps a field to rules that pick
  values by the record's group or by the values themselves, each with a CSS
  colour and an optional label; the first match wins. Without `pills`, a
  site has no pills and the build doesn't complain. The manifest carries
  `pills` per view instead of a `tone` on each filter value, and the page
  pills only the fields the site configured.

### Changed

- [ADR-002](record/decisions.d/ADR-002.md) v2 weakens the POSTMORTEM trigger, at the owner's request: one is
  due only for a broken release or published site, a revert on the default
  branch, or when the owner asks. A decision revised soon after landing,
  repeated CI failures and near-misses become `retro` notes. [SOP-001](record/procedures.d/SOP-001.md) v2 and
  CLAUDE.md follow.

### Added

- [ADR-014](record/decisions.d/ADR-014.md) (Proposed): the manifest carries `site.title` and a `tone` on each
  filter value. The header and tab titles show the record's own name, and
  status pills are coloured by what the value means (in force, pending,
  other), worked out by luria's rules, never by the word.

### Changed

- A default hidden field (views.yaml's `default.document.hide`) that a scheme lacks is skipped without a warning, since hiding it changes nothing; a default hidden field no scheme has is refused by name ([ADR-017](record/decisions.d/ADR-017.md) version 3).

### Documentation

- [RETRO-001](record/retrospectives.d/RETRO-001.md) (Draft): the design session, what to keep (a visual proposal as
  a branch, guards from real content, asking the producer, firing checks
  first) and four recommendations.
- [POSTMORTEM-001](record/postmortems.d/POSTMORTEM-001.md) (Draft): the record site served the wrong thing for 4 h 29
  min on 2026-12-21, twice over, with every run green. It prompted [ADR-015](record/decisions.d/ADR-015.md).

### Added

- A document page's facts open with its scheme, read as the scheme's title and linked to its list ([ADR-017](record/decisions.d/ADR-017.md) version 2). views.yaml's `document.header` and `document.hide` may name `scheme` like any field.

### Added

- views.yaml's `search: {fields: [...]}` names the fields search reads, by meaning and by keyword, between a document's title and its body ([ADR-021](record/decisions.d/ADR-021.md)). Without it search reads `summary`, as before. A field no scheme declares and no document carries is refused by name.

### Fixed

- When the page's script can't load or throws before rendering, the page
  says so ("This page couldn't start: app.js did not load…") and sets
  render state `error` with the reason, instead of a blank page stuck at
  `loading` ([DP-007](docs/design-principles.md#dp-7)).

### Changed

- [SOP-002](record/procedures.d/SOP-002.md) v2: creating the session branch from `main` is step 1, and the
  session pull request opens once the first unit has merged, since GitHub
  refuses one for a branch that matches `main`.

### Fixed

- List cells render their inline markdown (links, code, emphasis) the way a
  document's fields do, instead of showing it raw.
- A link to another record's document by absolute URL (another repository's
  `ADR-071.md`) stays a link to that record. It was rewritten into a link to
  this record's document with the same code.

### Changed

- A URL a field holds is a link, opening in a new tab: in a document's facts, and in a list's summary column.

### Changed

- In a list, each value of a vocabulary column is a link: to its term page when the site indexes the field, else to the list filtered to it when the view has that filter. A term page's status links to its scheme's list the same way. A many-valued cell is one link per value.

### Fixed

- The `generated` query lists a page a `views.yaml` binding writes once, as
  that binding. A scheme read as one page, the record description and the
  configuration reference were listed twice once they were bound: once as
  the page luria wrote, and once as the binding. A `scheme-document`,
  `record-description` or `configuration-reference` binding is named in
  the page's own words ("the Design principles document mantle writes").
- `.gitignore` ignores `node_modules` as a link as well as a directory. A
  symlinked `node_modules` committed by mistake breaks the published
  action: a runner cannot unpack a link to a path it does not have.

### Added

- A record server (`src/mcp/`, [ADR-024](record/decisions.d/ADR-024.md)): an MCP server that answers an agent from a published mantle site, or a local build, with the site's own search and queries. Tools: `search` (Blink8M or BM25, with the site's scheme, boost, near/hops, like and paging), `show`, `links` (both directions), `list`, `terms` and `graph`. Every answer says which build it is as of. Run it with `node src/mcp/server.js --source <site URL or build directory>`; the README says how to register it.
- `data/manifest.json` says which build it is: `build` holds the commit the record was built at, with its date, and the export's time and luria version.

### Changed

- `src/search.js`'s `connect` takes an optional `fetch`, so the same search runs outside a browser.

### Added

- A passage with `heading: false` has no heading of its own, and its
  prefaces and parts are laid out at its own depth. This is for a page
  whose top is not a heading, such as a README that opens on a logo and a
  badge and then gives its own `# Title` in its body.
- A relative `src` or `href` in an HTML tag in a passage, such as a
  README's centred `<img>`, is rebased like a markdown link. It is written
  in the source's frame and read from the output's.

### Added

- views.yaml `hover`: the text a link to a document shows when the pointer
  rests on it, a format over the document's fields (`"{title}"`), either
  site-wide or per scheme. It is filled when the data is built and read
  after a page is shown.

### Added

- A `journal-book` file binding in `views.yaml` writes a journal's books and
  its index into the directory `output` names: one book per period of the
  journal's `granularity`, its entries oldest first and its contents
  linking each heading's slug, and an index with the current book's entries
  newest first, then the shelf. It is the page luria's `index` writes for a
  journal, so a record can move its journals to mantle (luria ADR-171). The
  binding owns its directory and sweeps a book no entry fills.
  `publish.mjs --parity` matches all 6 of luria's devlog files and all 12 of
  nucleation's journal files byte for byte below the stamp.
- `record-meta.json` describes each journal (`journals`): its title, blurb,
  granularity, entry directory and output. `make_data` writes
  `journal.entries.parquet` with the entries of each bound journal, and of
  no other.

### Fixed

- A code inside an HTML comment is no longer linked when a file is
  rebased: a directive in a comment (`<!-- inactive-ok: ADR-010 -->`) names
  a code, it does not cite it.

### Added

- A `lines` layout for `select: sql` queries: each row is its own line,
  with no bullet, so a recursive query can indent, nest and head its rows.
- A `tree` layout: rows that are a tree's edges, walked depth-first, a node
  met again laid out by `again` without its subtree, so a reply thread or a
  cycle reads once.
- A `held` table every `select: sql` query can read: each relation from
  either side, as chains and patterns read it, so a query never copies the
  record's converses.
- `:vocabulary` in a query's SQL: the vocabulary of the page's term, so one
  query serves the pages of two vocabularies.
- `site:` in views.yaml, the published site's URL: in a file, a link to
  one of the site's routes (`#/page/...`) is written against it, so a
  composition bound both as a page and as a file links the same pages.

### Changed

- A publication's `tables:` are created as tables, each once, rather than
  as views evaluated again by every query that reads them.

### Changed

- mantle runs on luria 2.5.0. A record can now declare a chain with no
  `output:`, and the site still shows the chain. luria 2.3.0 refused such a
  chain, so the site build failed on it.
- The site's list of lines and outlines no longer has a "luria writes it to"
  column. A record need not commit a markdown copy of a view, and nucleation
  commits none, so the column showed blanks and deleted paths.

### Fixed

- `record-meta.json`'s `generated` is read off luria's config rather than
  luria 2.x's view record (`luria.views`), which luria 3.0 removes with
  its renderers (luria ADR-171). On a 2.x record it says what that record
  said, field for field; on a 3.0 record it no longer fails to import.

### Changed

- mantle pins luria 3.0.0 (was 2.5.0). The site action and `publish` export a record with it when the record names no luria of its own.
- mantle's own record is on luria 3.0. `luria upgrade publication` bound its five scheme indexes in `views.yaml`, deleted `paths.reports`, and deleted the three 2.x status reports. The Docs workflow's generate job now runs this checkout's `publish` action after `luria index`, and commits what it writes.

### Added

- A value page may expand over a field its scheme groups by that no
  vocabulary declares (an axis, or a plain `tags`): it is open, its values
  are the ones the documents hold, as luria grouped it.
- A publication with no `default:` list view gets one (code, title and
  status), so a record that binds only files still has a site.

### Changed

- A value page links back to the index the publication binds for its
  scheme (its `scheme-index` binding) when there is one. luria 3.0 writes
  no index and names none (luria ADR-171).
- The `generated` query lists only what luria still writes: a scheme it
  renders, a chain page it writes, and a journal's books no binding here
  writes instead. Before, a scheme without `output` was listed as a luria
  index, and a journal mantle binds was listed twice.
- `record-meta.json` is read from luria 3.0 as well as 2.x: no value view,
  and no chain or pattern page, reads as none.

### Fixed

- A relative link rebased between two files in the same directory keeps
  the spelling its author wrote, where it was re-derived before
  (`../../docs/x.md` read as `../x.md`).

### Fixed

- The site action fetches the history of a shallow checkout before installing
  luria from it (`luria: -e .` or a path). luria reads its version from the
  checkout's tags as it installs, so without them the build stamp said
  `0.1.dev1+g…`. A record's workflow no longer needs `fetch-depth: 0` for it.

### Fixed

- A pattern's `facet_by` values are exported whether or not luria names a
  page for it. On luria 3.0 no pattern has an `output` (luria ADR-171), so
  an outline written for a views.yaml `outline` binding showed only each
  row's status. On nucleation's `docs/arguments-by-conclusion.md` that
  meant every row's role and form went missing.

### Added

- `publish/action.yml`, a composite action that writes (`mode: write`) or
  checks (`mode: check`) the markdown files a record's views.yaml binds,
  with the luria the record runs. It builds only the export, record-meta
  and the Parquet those files need: no search index and no page.

### Changed

- The `generated` query lists the files the publication itself writes,
  after luria's views, so a file that moves from luria to mantle stays on
  the list.

### Added

- A `record-description` file binding in `views.yaml` writes the record
  description luria wrote to `docs/record.md`: the shape a record was
  configured to have, laid out from the facts `luria export` carries in its
  `descriptions` table. An export without that table is refused by name.
  `publish.mjs --parity` matches the page of luria, mantle and luria's nine
  examples byte for byte.

### Added

- A publication's SQL can read two more tables. `groups` has one row for
  each value of each group a scheme declares on a field (`scheme`,
  `field`, `name`, `value`), so a single query can select every scheme's
  undecided documents in that scheme's own words. `citations` holds the
  export's citation sites (`path`, `line`, `code`, `resolves`, `excused`),
  so a query can count what cites a document.
- A passage's `query:` may name a list of queries, laid out in order after
  its body: for example a report's count, then its rows.

### Fixed

- The record meta reads luria 3.0, which has no `paths.reports`. A
  bootloader's generated-files list names the status reports only where
  luria still writes them.

Together these let luria's pending-decisions report be a composition of
the record's own passage and SQL (luria ADR-171).

### Fixed

- The generated-files list names a `scheme-document` binding by its
  scheme's title. It printed "the [object Object] document", because the
  binding carries its scheme resolved (`{prefix, dir, ...}`), not a prefix.

### Added

- A `scheme-document` file binding in `views.yaml` writes a scheme read as
  one page, as luria writes a `render: document` scheme: the scheme's stub
  (or luria's default heading), then every document's body in order, each
  under an `id` anchor keyed to its number and followed by its version, what
  shaped it, its status and its origin. `publish.mjs --parity` matches
  luria's, nucleation's and mantle's design principles and the two luria
  examples' pages byte for byte.
- `record-meta.json` gives each scheme its `influence` field and `output`.

### Added

- A `documents` binding writes every document of one scheme to the file
  that document's own `path:` names (or the field the binding's `field:`
  names). Each is laid out as a composition rooted at itself. A reference
  to such a document, whether a code or a link to its source, lands on the
  written file from every file mantle writes. Two documents written to one
  file, and a path outside the record, are refused by name. This lets a
  record's hand-written docs (a README, a how-to) be documents of the
  record and still be read where they always were.

### Fixed

- A link whose label is a code span, such as
  ``[`luria lint`](cli.md#luria-lint)``, is rebased like any other link.
  The code span used to hide the link's target, which was then written
  unchanged into a file in another directory.

### Added

- A `scheme-index` file binding in `views.yaml` writes a scheme's index page
  as `luria index` does: the scheme's README.stub (or luria's default page),
  a block per grouped field (the axis's values with their documents, every
  other field's values as counts), the status legend, and every document's
  row. A value is linked to its page where luria's view or the publication's
  own `value-page` binding writes one. `publish.mjs --parity` matches
  luria's 2 index pages and nucleation's 17 byte for byte.
- `record-meta.json` gives each scheme its `render`, `stub`, `axis`,
  `grouped` fields, status `legend` and `value_pages`.

### Added

- The site action takes `luria`: a pip spec for the luria to export the
  record with, installed from the record's root after mantle. For example
  `-e .` for luria's own record, or a version pin. A record that runs a
  newer luria than mantle's pin is then exported by its own luria, not
  mantle's.
- views.yaml `title` names the site. Without it the site takes the
  record's title: luria's `site.title` before luria 3.0, which has no
  `site:`, and the repository's name after.

### Added

- A site can keep its documentation apart from its record. views.yaml
  `docs` names a scheme whose documents are the docs, and a `home` among
  them.
  - The site then opens on that home page, and the nav gets **Docs** and
    **Record** parts, marking the one the reader is in.
  - A docs page reads as a page, without facts or relations.
  - The Record's lists leave the docs out.
  - With `docs.source_url`, a link in a docs page to a file the site does
    not publish (a source file, a generated page) opens where the
    repository shows it, read from the page's source.
  - The record's lists are still at `#/list`.
  - `scripts/check-site.mjs` opens the docs home and the lists both.

### Added

- A passage's query can be `select: sql`. The SQL runs over the record's
  tables, and its rows are laid out as a `table`, a `list`, or `sections`
  grouped by a column, which nest through `then` ([ADR-026](record/decisions.d/ADR-026.md)). `:term` stands
  for the page's term, and `:group(SCHEME.group)` for the statuses a group
  declares.
- A composition can be laid out once per term of a vocabulary (`each:`),
  each page from a fixed root or from the term's own document
  (`root: term`). Its passages can also carry `preface:` passages and fill
  `{term.label}`.
- `pages:` in views.yaml puts a composition on the site at `#/page/NAME`
  (or `#/page/NAME/TERM`), with no markdown file. The site build lays it
  out, and the views index lists it under "Pages".
- A `sql` query can read `terms` (every vocabulary's terms, in order) and
  the record's own `tables:`, named SQL shared by several queries.

### Changed

- The default stubs of `scheme-index` and `scheme-document`, and the
  stamps of `record-description` and `configuration-reference`, stamp the
  page as generated by `mantle publish`, not by `luria index`, which
  luria has retired (luria ADR-181). The prefix is the one luria reads as
  mantle's (`stamps.MANTLE_RE`). A page a record's own stub stamps is
  unchanged. The configuration reference's italic line is luria's
  (`config_doc.STAMP`, carried in the export) and still names
  `luria index`.

### Fixed

- mantle's own record loads on luria 3.1.0, which its Docs workflow runs
  from luria's `main`. `luria upgrade publication` bound the design
  principles (`dp-document`) and the record description (`record`), and
  deleted `paths.docs`, which 3.1 refuses (luria ADR-180).
- mantle pins luria 3.1.0, not 3.0.0. The record description's facts
  (the export's `descriptions` table) come only from luria 3.1, so the
  site job failed on mantle's own record once it bound `record`. The test
  that checked `generated` against luria 2.x's view record, which luria
  3.1 removed, now states what `generated` should be.

### Added

- Every page about a term of a sourced vocabulary opens with a strip
  linking the term's other pages: Read (its manuscript, where it has one),
  the document defining it, each page published per term, and the
  documents carrying it ([ADR-028](record/decisions.d/ADR-028.md)). On nucleation's site a WORK document
  now leads straight to its manuscript, and the work's map, contents and
  chapters link back. The strip replaces the term page's "Read the
  manuscript" line.

### Added

- A `value-page` binding owns the directory its pages land in. `publish`
  removes a page there that it no longer writes, such as a retired value's
  page or a hand-written file. Under `--check` and `--parity` it reports
  that page as stale instead. A binding whose `{term}` is in a directory
  name, not the file name, is refused: such a binding would own no single
  directory.

### Added

- A `value-page` file binding in `views.yaml` writes one markdown file per
  value of `each: SCHEME.field`: the value's label and blurb, its count, and
  the documents holding it as the scheme's index rows. It is the page
  luria's `luria:scheme-value.md.j2` view writes, so a record can move such
  a view from `luria.yaml` to mantle (luria ADR-171). `publish.mjs --parity`
  matches luria's 16 value pages byte for byte below the stamp.
- `record-meta.json` gives each scheme its `dir`, `index` and `successor`
  field, and each vocabulary field its `about` (the vocabulary's own label
  and blurb, or null).

### Changed

- mantle runs luria 3.2.0, and pins it everywhere it installs luria: the
  package, the docs workflow's installs, and its luria actions, which were
  on `@main`. Unpinned, the next run would have installed 3.2.0, which
  refuses this record's `code.globs`, before anyone had upgraded it.
- `luria.yaml` binds its text checks through bundles and roles
  (`luria upgrade check-bundles`, [LU-ADR-182](https://github.com/dmarx/luria/blob/main/record/decisions.d/ADR-182.md)). The workflow files are
  now read for citations, so `pages.yml`'s citations of [ADR-015](record/decisions.d/ADR-015.md) join
  the `retired-citations` report.

<!-- luria-insert-here -->
