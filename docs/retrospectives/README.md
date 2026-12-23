# RETRO documents

<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->

**The record** (0) — what the four layers hold, and the rules between them.

**Mechanism** (0) — collectors, generators, the lint, the directive vocabulary.

**Process** (2) — how the machinery is adopted, run, and reported on:
[001](../../record/retrospectives.d/RETRO-001.md) · [002](../../record/retrospectives.d/RETRO-002.md)

**Architecture** (0) — how mantle is built — the shell, the manifest, the data it reads.

**Product** (2) — what a visitor and a publishing project get, and what they are spared:
[001](../../record/retrospectives.d/RETRO-001.md) · [002](../../record/retrospectives.d/RETRO-002.md)

**By status:** Draft (2) · Accepted (0) · Superseded (0)

What the status column means in this scheme — the words are luria's, the meanings are this project's.

| Status | | Means |
|---|---|---|
| `Draft` | Draft | Written and not yet accepted by the owner |
| `Accepted` | Accepted | The owner accepts its account of what happened and what it recommends |
| `Superseded` | Superseded | Replaced by a later review of the same change, named in `superseded_by` |

| # | Title | Summary | Status |
|---|---|---|---|
| [RETRO-001](../../record/retrospectives.d/RETRO-001.md) | A design for the page, and the units it surfaced | The session that proposed a design for the page as a pull request and took the units it surfaced through to the session PR. Kept on purpose: a visual proposal as a branch with screenshots; a guard written for the invariant, from real record content, which caught a cross-record mislink; asking luria's config what statuses mean instead of naming its words; firing each check before trusting it. Not well: a one-line UI instruction ([POSTMORTEM-001](../../record/postmortems.d/POSTMORTEM-001.md)), one lint catch, a near-collision of decision numbers between parallel units, and tags the session couldn't write. Recommends revising [ADR-004](../../record/decisions.d/ADR-004.md) for UI instructions, merge-time numbering if parallel units become usual, mapping view anchors to codes, and declaring `pending:`. | Draft |
| [RETRO-002](../../record/retrospectives.d/RETRO-002.md) | Configuration in the site's words, and branches whose state I assumed | The session from [RETRO-001](../../record/retrospectives.d/RETRO-001.md) to nucleation's back-merge: 24 mantle pull requests, five session merges, and the work in luria, the anthology and nucleation around them. Kept: checking every unit on a real consumer, fixing a guard's catch at its source, finding a cause by listing what reaches the error. Not well: five owner corrections of one assumption, that mantle may name a record's categories; a stranded session branch and a push to a merged one, both state assumed rather than read; two reported causes taken as the starting point; a fix to main that broke the back-merge; newest-first history, three more times; and main red for 4 h 14 min after a luria release. Recommends a design principle for configuration, two SOP checks on branch state, causes under [ADR-004](../../record/decisions.d/ADR-004.md)'s ground truth, a luria command for history, and pinning luria in CI. | Draft |

