---
number: 1
status: Draft
title: 'A design for the page, and the units it surfaced'
tags:
- process
- product
date: '2026-12-21'
reviews:
- ADR-004
- ADR-005
- ADR-013
prompted:
- ADR-004
pull_requests:
- https://github.com/dmarx/mantle/pull/21
- https://github.com/dmarx/mantle/pull/22
- https://github.com/dmarx/mantle/pull/23
- https://github.com/dmarx/mantle/pull/24
- https://github.com/dmarx/mantle/pull/25
- https://github.com/dmarx/mantle/pull/26
- https://github.com/dmarx/mantle/pull/27
discussions:
- https://claude.ai/code/session_01HcmtbrjRasC4ZNQP1vVj2r
summary: >-
  The session that proposed a design for the page as a pull request and took
  the units it surfaced through to the session PR. Kept on purpose: a visual
  proposal as a branch with screenshots; a guard written for the invariant,
  from real record content, which caught a cross-record mislink; asking
  luria's config what statuses mean instead of naming its words; firing each
  check before trusting it. Not well: a one-line UI instruction
  ([POSTMORTEM-001](../postmortems.d/POSTMORTEM-001.md)), one lint catch, a near-collision of decision numbers
  between parallel units, and tags the session couldn't write. Recommends
  revising [ADR-004](../decisions.d/ADR-004.md) for UI instructions, merge-time numbering if parallel
  units become usual, mapping view anchors to codes, and declaring
  `pending:`.
---

# RETRO-001: A design for the page, and the units it surfaced

## What it covers

The session of 2026-12-21 that began with "critique the aesthetics … I'm
basically inviting you to propose a design" and closed with six units in
the session pull request dmarx/mantle#22: a design for the page (dmarx/mantle#21),
[SOP-002](../procedures.d/SOP-002.md) v2 (dmarx/mantle#23), list cells rendering their markdown (dmarx/mantle#24), [ADR-014](../decisions.d/ADR-014.md) (dmarx/mantle#25),
[ADR-015](../decisions.d/ADR-015.md) with a live deploy check (dmarx/mantle#26), and the shell reporting its own load
failure (dmarx/mantle#27). The Pages breakages in the middle of it have their own
account in [POSTMORTEM-001](../postmortems.d/POSTMORTEM-001.md). This review is about how the work went.

There has been no RETRO before, so this one reads every `retro` note in
the record: 2026-11-26 19:17, 2026-11-26 19:44, 2026-12-21 00:55 and
2026-12-21 07:00. No `earmarked` note is open, so there is none to answer.

## What went well, and why

**Proposing the design as a branch, not a picture.** Asked for a design, I
built it in `index.html` and `src/main.js` and showed before and after
screenshots of the real page ([DP-015](../../docs/design-principles.md#dp-15)). The proposal was the pull request,
and adopting it was a merge. It also showed what styling alone couldn't
settle, and three of those became their own units: status colours, a site
name, and rendered summaries. A mockup would have hidden all three. Worth
keeping: **for a visual question, the answer is a pull request with
screenshots.**

**A guard written for the invariant caught a worse bug than the one it
guarded.** The test for "a list summary shows no raw markdown" ([DP-010](../../docs/design-principles.md#dp-10))
fed in a real summary. It failed because a link to [NU-ADR-071](https://github.com/dmarx/nucleation/blob/main/record/decisions.d/ADR-071.md) on GitHub
was being rewritten to this record's own document with that number, a silent
cross-record mislink that no list styling would have shown. Taking the
fixture from real record content, not a made-up string, is what found it.

**Asking the producer instead of naming its words.** The obvious way to
colour statuses was to hard-code `Active` as green. Reading luria's config
first showed it already says what each status means: each scheme's
`active` word and its undecided set. [ADR-014](../decisions.d/ADR-014.md) passes that through, so
RETRO's `Accepted` is green with no code naming it. The same reading
turned up `site.title`, so the site name needed no new key in
`views.yaml`. This is the 2026-11-26 19:17 lesson again, **ask what the
system already records**, now applied to configuration as well as to CI
history.

**Firing every new check before trusting it.** `check-site.mjs` was run
against three broken builds before it went into the workflow ([DP-004](../../docs/design-principles.md#dp-4)). That
showed a real gap: a build whose script throws made the check wait 120 s on
each of four pages. Fixing that led to dmarx/mantle#27, where the page itself says why
it couldn't start.

## What did not go well

**A one-line instruction for a settings page** (note of 2026-12-21 07:00).
The detail is in [POSTMORTEM-001](../postmortems.d/POSTMORTEM-001.md). For this review, the pattern is that a
fix for the owner to make in a UI was written as an aside, and nothing
checked its result.

**The record's lint was left to CI and caught me once.** [SOP-002](../procedures.d/SOP-002.md) v2's first
push failed docs-check, because `history` has to end at the document's
version. CLAUDE.md leaves lint to CI on purpose. One catch is the net
working. Nothing changes unless it catches again: then, by CLAUDE.md's
last ground rule, the hazard is upstream, and the fix is a scaffold that
writes `history` correctly, not more care.

**Parallel units nearly collided on a decision number.** [ADR-015](../decisions.d/ADR-015.md)'s branch
was cut while [ADR-014](../decisions.d/ADR-014.md) was still unmerged on another, so `luria new adr`
would have handed out 014 again. I merged [ADR-014](../decisions.d/ADR-014.md) first. [ADR-005](../decisions.d/ADR-005.md) expects
collisions between sessions. This one was inside a session, between
parallel units.

**The session couldn't write tags.** The git proxy and the API both refused
the archive tag for `gh-pages`, so that step and the branch deletion went
back to the owner, after the owner had approved both.

## Earlier notes, read again

- **2026-11-26 19:17**, reading CI history instead of timing local runs.
  Applied again here, to luria's configuration (above).
- **2026-11-26 19:44**, a rule's purpose against its literal reading. It
  came back in a small form: I reported creating the session branch from
  `main` as a deviation from [SOP-002](../procedures.d/SOP-002.md). The owner called it "appropriate
  protocol in preparation of the session PR", and [SOP-002](../procedures.d/SOP-002.md) v2 says so.
- **2026-12-21 00:55**, practice how you play. Kept: every feature this
  session was built in place. Its follow-through also held: `experiments/`
  stayed untouched, and the site check went in `scripts/`.

## Recommendations

For the owner to decide. The first was filed as [ADR-004](../decisions.d/ADR-004.md) v2, which
`prompted` names. The others aren't filed.

1. **Name the control, the value, and the wrong value** when a fix is the
   owner's to make in a UI, and check the result once they say it's done.
   This belongs in [ADR-004](../decisions.d/ADR-004.md)'s "report from ground truth", as a revision.
2. **Number decisions when they merge, not when they're filed**, if
   parallel units become usual. That is luria's `merge` allocation
   ([LU-ADR-049](https://github.com/dmarx/luria/blob/main/record/decisions.d/ADR-049.md)), which [ADR-005](../decisions.d/ADR-005.md) already names for concurrent sessions.
3. **Map links into generated views back to codes**, so a link to
   `design-principles.md#dp-15` opens [DP-015](../../docs/design-principles.md#dp-15). A decision about how mantle
   reads a producer's anchors ([DP-008](../../docs/design-principles.md#dp-8)).
4. **Declare `pending:` in luria.yaml**, so a `Draft` RETRO or POSTMORTEM
   reads as pending and not as "other" ([ADR-014](../decisions.d/ADR-014.md)'s consequence).
