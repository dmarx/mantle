# RETRO documents

<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->

**The record** (0) — what the four layers hold, and the rules between them.

**Mechanism** (0) — collectors, generators, the lint, the directive vocabulary.

**Process** (1) — how the machinery is adopted, run, and reported on:
[001](../../record/retrospectives.d/RETRO-001.md)

**Architecture** (0) — how mantle is built — the shell, the manifest, the data it reads.

**Product** (1) — what a visitor and a publishing project get, and what they are spared:
[001](../../record/retrospectives.d/RETRO-001.md)

**By status:** Draft (1) · Accepted (0) · Superseded (0)

What the status column means in this scheme — the words are luria's, the meanings are this project's.

| Status | | Means |
|---|---|---|
| `Draft` | Draft | Written and not yet accepted by the owner |
| `Accepted` | Accepted | The owner accepts its account of what happened and what it recommends |
| `Superseded` | Superseded | Replaced by a later review of the same change, named in `superseded_by` |

| # | Title | Summary | Status |
|---|---|---|---|
| [RETRO-001](../../record/retrospectives.d/RETRO-001.md) | A design for the page, and the units it surfaced | The session that proposed a design for the page as a pull request and took the units it surfaced through to the session PR. Kept on purpose: a visual proposal as a branch with screenshots; a guard written for the invariant, from real record content, which caught a cross-record mislink; asking luria's config what statuses mean instead of naming its words; firing each check before trusting it. Not well: a one-line UI instruction ([POSTMORTEM-001](../../record/postmortems.d/POSTMORTEM-001.md)), one lint catch, a near-collision of decision numbers between parallel units, and tags the session couldn't write. Recommends revising [ADR-004](../../record/decisions.d/ADR-004.md) for UI instructions, merge-time numbering if parallel units become usual, mapping view anchors to codes, and declaring `pending:`. | Draft |

