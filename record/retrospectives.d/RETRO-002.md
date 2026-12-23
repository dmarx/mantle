---
number: 2
status: 'Draft'
title: "Configuration in the site's words, and branches whose state I assumed"
tags:
- process
- product
date: '2026-12-23'
summary: >-
  The session from [RETRO-001](RETRO-001.md) to nucleation's back-merge: 24 mantle pull requests, five session merges, and the work in luria, the anthology and nucleation around them. Kept: checking every unit on a real consumer, fixing a guard's catch at its source, finding a cause by listing what reaches the error. Not well: five owner corrections of one assumption, that mantle may name a record's categories; a stranded session branch and a push to a merged one, both state assumed rather than read; two reported causes taken as the starting point; a fix to main that broke the back-merge; newest-first history, three more times; and main red for 4 h 14 min after a luria release. Recommends a design principle for configuration, two SOP checks on branch state, causes under [ADR-004](../decisions.d/ADR-004.md)'s ground truth, a luria command for history, and pinning luria in CI.
reviews:
- ADR-002
- ADR-004
- ADR-005
- ADR-016
- ADR-017
pull_requests:
- https://github.com/dmarx/mantle/pull/28
- https://github.com/dmarx/mantle/pull/30
- https://github.com/dmarx/mantle/pull/32
- https://github.com/dmarx/mantle/pull/34
- https://github.com/dmarx/mantle/pull/35
- https://github.com/dmarx/mantle/pull/36
- https://github.com/dmarx/mantle/pull/37
- https://github.com/dmarx/mantle/pull/38
- https://github.com/dmarx/mantle/pull/39
- https://github.com/dmarx/mantle/pull/40
- https://github.com/dmarx/mantle/pull/41
- https://github.com/dmarx/mantle/pull/42
- https://github.com/dmarx/mantle/pull/43
- https://github.com/dmarx/mantle/pull/44
- https://github.com/dmarx/mantle/pull/45
- https://github.com/dmarx/mantle/pull/47
- https://github.com/dmarx/mantle/pull/48
- https://github.com/dmarx/mantle/pull/49
- https://github.com/dmarx/mantle/pull/50
- https://github.com/dmarx/mantle/pull/51
- https://github.com/dmarx/mantle/pull/52
- https://github.com/dmarx/mantle/pull/53
- https://github.com/dmarx/mantle/pull/54
- https://github.com/dmarx/mantle/pull/55
- https://github.com/dmarx/luria/pull/469
- https://github.com/dmarx/luria/pull/470
- https://github.com/dmarx/luria/pull/471
- https://github.com/dmarx/luria/pull/472
- https://github.com/dmarx/luria/pull/473
- https://github.com/dmarx/anthology-of-the-sota/pull/413
- https://github.com/dmarx/anthology-of-the-sota/pull/414
- https://github.com/dmarx/anthology-of-the-sota/pull/415
- https://github.com/dmarx/nucleation/pull/1145
- https://github.com/dmarx/nucleation/pull/1148
- https://github.com/dmarx/nucleation/pull/1158
- https://github.com/dmarx/nucleation/pull/1159
- https://github.com/dmarx/nucleation/pull/1167
- https://github.com/dmarx/nucleation/pull/1168
discussions:
- https://claude.ai/code/session_01HcmtbrjRasC4ZNQP1vVj2r
---

# RETRO-002: Configuration in the site's words, and branches whose state I assumed

## What it covers

The stretch from [RETRO-001](RETRO-001.md)'s merge (dmarx/mantle#28, 2026-12-21) to the
back-merge that cleared nucleation's `main` (dmarx/nucleation#1168,
2026-12-23), all in one session. In mantle: 24 pull requests, five of them
session pull requests into `main` (dmarx/mantle#39, [#41](https://github.com/dmarx/mantle/issues/41), [#45](https://github.com/dmarx/mantle/issues/45), [#49](https://github.com/dmarx/mantle/issues/49), [#55](https://github.com/dmarx/mantle/issues/55)).
They brought the record onto luria 2.3.0, made pills and the document
layout site configuration ([ADR-016](../decisions.d/ADR-016.md), [ADR-017](../decisions.d/ADR-017.md)), landed a stranded session's
GitHub Action, made search's fields configurable ([ADR-021](../decisions.d/ADR-021.md)), and added the
side panel, code-only links ([DP-016](../../docs/design-principles.md#dp-16)), the loading spinner, vocabulary links
([ADR-022](../decisions.d/ADR-022.md)) and manuscripts ([ADR-023](../decisions.d/ADR-023.md)). Around it: five luria pull requests
(dmarx/luria#469 to [#473](https://github.com/dmarx/mantle/issues/473), and the 2.2.2 release), the anthology's upgrade
(dmarx/anthology-of-the-sota#413 to [#415](https://github.com/dmarx/mantle/issues/415)), and six nucleation pull requests
moving its pin and fixing its CI.

The `retro` notes filed since [RETRO-001](RETRO-001.md) are read here: 2026-12-21 08:57,
2026-12-21 18:22, 2026-12-21 18:46, 2026-12-22 04:00 and 2026-12-22 20:03.
No `earmarked` note is open.

## What went well, and why

**Every unit was checked on a real consumer before it merged.** Each
change was built against nucleation, the anthology, or both, and opened in
a browser, not judged by its unit tests alone. That is what found the
leftover tooltip code that blanked every list page (note of 18:22), and the
real numbers in [ADR-023](../decisions.d/ADR-023.md)'s first application: 32 chapters, 1,101 documents
cited. It is [DP-011](../../docs/design-principles.md#dp-11) practised: the record that writes manuscripts, and the
one that writes none, were both built before the decision merged.

**Fixing a guard's catch at its source.** Asking a luria command for
`--help` ran it twice in one day (note of 08:57). The fix went into
CLAUDE.md's wording, which told me `--help` could go anywhere. I haven't
hit it since.

**Listing what reaches the error box.** The failing-then-loading page
(note of 20:03) was found only once I listed every caller of `fail()`. The
two theories before that, a timeout and a redeploy, were each tested and
dropped on evidence rather than argued.

**Reading state before acting on it, where it was done.** Before moving
the anthology's pin, I checked [#415](https://github.com/dmarx/mantle/issues/415) and found it still open at the older
pin, so it was updated rather than opening a rival pull request. The
back-merge failure was read from the job's log, which named the file
before I had a theory.

## What did not go well

**The owner corrected the same kind of assumption five times.**
- the tone vocabulary;
- pills forced on every filterable column;
- pills keyed by how they look rather than set on the field (notes of
  18:22 and 18:46);
- the defaults that assumed field names (the owner's question, "what are
  other mantle defaults that might be tied to assumptions about how a
  particular record is configured", which led to [ADR-017](../decisions.d/ADR-017.md) v3 and [ADR-021](../decisions.d/ADR-021.md));
- `body` reserved by name.

Each time, mantle had named a category, or presumed a field, that only
nucleation's shape suggested. The test from the 18:22 note ("if the
publisher names a category, ask whether every record would choose it")
caught the later cases only after the owner raised them. [ADR-016](../decisions.d/ADR-016.md) had a
version 2 24 minutes after version 1 merged. A correction caught in review
is the review working, but five on one axis is a principle not yet written
down.

**A session's work stranded on its branch** (note of 2026-12-22 04:00). It
cost a proposal to build the action a second time, and three decision
numbers filed twice. Nothing checks for a session branch ahead of `main`
with no open pull request.

**I pushed to a branch whose pull request had already merged.**
dmarx/nucleation#1145 had merged; I pushed the pills to its branch, where
they reached nothing, and the owner noticed ("maybe you pushed a commit to
a stale branch"). dmarx/nucleation#1148 carried them instead. [ADR-004](../decisions.d/ADR-004.md)'s
ground-truth rule covers what I report, but this was an action taken on
remembered state. It is the same family as the stranded branch: a branch's
state assumed, not read.

**I took a reported cause as the starting point, twice.** The owner's
"timeout" (note of 20:03) and the owner's "I think the issue is a cycle" on
nucleation's failing Docs. Both times the theory was the owner's guess,
offered as one. The second time I chased the cycle and the 206 unexplained
`uses` before reading what lint exits on: both are warnings, and the
failure was one history in the wrong order. Reading the failing step's
output first would have found it in one call each time.

**A fix to `main` broke the back-merge into `staging`.** At the owner's
direction, ADR-202's history fix went straight to nucleation's `main`
(dmarx/nucleation#1159) while `staging` was mid-rework. `staging` had moved
the same file on to version 4, so the next back-merge failed and `main`'s
Docs went red again until dmarx/nucleation#1168. Checking the file on
`staging` before committing to `main` would have shown it, and the
back-merge could have gone in as part of the same piece of work. No site
broke and nothing was reverted, so by [ADR-002](../decisions.d/ADR-002.md) v2 this is a note here, not
a POSTMORTEM.

**History written newest-first is still being written.** [RETRO-001](RETRO-001.md) said
that if lint caught a misordered `history` again, the hazard was upstream.
It has caught three since, all in nucleation and all by other sessions:
RETRO-020, ADR-202 at version 3, and its version 4 under a temporary code.
mantle's own record wasn't caught this time. The cause is still that
nothing writes a history entry but a hand, and a hand puts the newest on
top.

**mantle's `main` was red for 4 h 14 min.** Its Docs run of 2026-12-21
18:42 UTC refused `luria.yaml`'s retired keys, because CI installs luria
from its `main` and the migration to 2.3.0 was waiting in the session pull
request. It cleared when dmarx/mantle#22 merged at 22:56. No published site
broke, since the site job doesn't run luria, but a producer's release could
turn a consumer's `main` red with nothing merged.

**Smaller.** The permission classifier refused two of my merges into
nucleation's `staging`, so they went back to the owner, as the tags did in
[RETRO-001](RETRO-001.md). The site check's new manuscript step was fired only on sites
where it passes, not on a broken chapter ([DP-004](../../docs/design-principles.md#dp-4)).

## Earlier recommendations, read again

[RETRO-001](RETRO-001.md)'s four:

1. Name the control and the wrong value: filed as [ADR-004](../decisions.d/ADR-004.md) v2
   (dmarx/mantle#30).
2. Number decisions at merge: not needed yet. [#51](https://github.com/dmarx/mantle/issues/51) to [#53](https://github.com/dmarx/mantle/issues/53) ran in parallel,
   and only one of them filed a decision.
3. Map links to generated views back to codes: not done.
4. Declare `pending:`: done in the luria 2.3.0 migration (`pending:
   undecided`).

## Recommendations

For the owner to decide. None is filed.

1. **A design principle: mantle names no category a record would have to
   translate into.** Presentation is the site's choice in `views.yaml`,
   leaving it out means plain, and a default may assume only what luria
   guarantees. The five corrections above become one rule, written before
   the sixth.
2. **[SOP-001](../procedures.d/SOP-001.md) checks for stranded branches**, in
   every repository the session touched: a session or unit branch ahead of
   its target with no open pull request.
3. **[SOP-002](../procedures.d/SOP-002.md) reads a branch's pull request state
   before pushing to it.** A merged pull request means a new branch.
4. **[ADR-004](../decisions.d/ADR-004.md)'s ground truth covers causes too.**
   A reported cause is a hypothesis: read the failing step's output before
   acting on it.
5. **When a fix goes to a branch another line is ahead of**, check the file
   on that line, and carry the back-merge in the same piece of work. This is
   nucleation's to adopt, since its `staging` is the case.
6. **A luria command that appends a history entry**: bump `version`, add the
   entry last, and date it. Lint can only catch the order after the fact; a
   command would remove the hand that gets it wrong. It is luria's to build.
7. **Pin luria in mantle's CI**, so a luria release reaches `main` through a
   pull request that moves the pin, as mantle's own pin reaches its sites.
   It is a CI change, so the owner's call.
