# SOP documents

<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->

**The record** (0) — what the four layers hold, and the rules between them.

**Mechanism** (0) — collectors, generators, the lint, the directive vocabulary.

**Process** (2) — how the machinery is adopted, run, and reported on:
[001](../../record/procedures.d/SOP-001.md) · [002](../../record/procedures.d/SOP-002.md)

**Architecture** (0) — how mantle is built — the shell, the manifest, the data it reads.

**Product** (0) — what a visitor and a publishing project get, and what they are spared.

**By status:** Active (0) · Proposed (2) · Deferred (0) · Superseded (0) · Rejected (0)

What the status column means in this scheme — the words are luria's, the meanings are this project's.

| Status | | Means |
|---|---|---|
| `Active` | Active | In force — the current answer, and what a citation should normally point at |
| `Proposed` | Proposed | Not in force yet — an open question, so citing it as settled is the thing the report catches |
| `Deferred` | Deferred | Not in force and not being worked on; the question is real and the answer is waiting on something |
| `Superseded` | Superseded | No longer in force because something replaced it; the successor is named in the field, not the prose |
| `Rejected` | Rejected | No longer in force and nothing replaced it — kept because a rejection is worth being able to point at |

| # | Title | Summary | Status |
|---|---|---|---|
| [SOP-001](../../record/procedures.d/SOP-001.md) v2 | Close a batch of work | Ending a session: make sure every pull request and branch is in a known state, that the work's retro notes are filed, and that the review triggers of [ADR-002](../../record/decisions.d/ADR-002.md) have been checked and reported to the owner, who decides whether a retrospective or postmortem is written. | Proposed |
| [SOP-002](../../record/procedures.d/SOP-002.md) v2 | Run a session's work through a session pull request | Create the session branch from `main` if it isn't on the remote, take each logical unit through its own branch and pull request into it, squash-merging each when green, and open the session pull request into `main` once the first unit has merged. The owner then reviews the session as one commit per unit, and merges it with a merge commit. | Proposed |

