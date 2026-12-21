# POSTMORTEM documents

<!-- GENERATED below this line by `luria index` — edit README.stub instead. -->

**The record** (0) — what the four layers hold, and the rules between them.

**Mechanism** (0) — collectors, generators, the lint, the directive vocabulary.

**Process** (1) — how the machinery is adopted, run, and reported on:
[001](../../record/postmortems.d/POSTMORTEM-001.md)

**Architecture** (0) — how mantle is built — the shell, the manifest, the data it reads.

**Product** (1) — what a visitor and a publishing project get, and what they are spared:
[001](../../record/postmortems.d/POSTMORTEM-001.md)

**By status:** Draft (1) · Accepted (0) · Superseded (0)

What the status column means in this scheme — the words are luria's, the meanings are this project's.

| Status | | Means |
|---|---|---|
| `Draft` | Draft | Written and not yet accepted by the owner |
| `Accepted` | Accepted | The owner accepts its account of what happened and what it recommends |
| `Superseded` | Superseded | Replaced by a later review of the same change, named in `superseded_by` |

| # | Title | Summary | Status |
|---|---|---|---|
| [POSTMORTEM-001](../../record/postmortems.d/POSTMORTEM-001.md) | The record site served the wrong thing for 4 h 29 min, twice over, with every run green | From 02:22:37 to 06:51:39 UTC on 2026-12-21 the site was wrong, with every run green. First the spikes' leftover gh-pages branch overwrote the Actions deploy. Then, after a one-line fix in my report, a branch source published the unbuilt page, which sat at a blank loading. Causes: two publishers, nothing checking the published site, a UI instruction without the control or the wrong value, and a page that couldn't report its own failure. [ADR-015](../../record/decisions.d/ADR-015.md) and dmarx/mantle#27 address three; [ADR-004](../../record/decisions.d/ADR-004.md) v2, from [RETRO-001](../../record/retrospectives.d/RETRO-001.md)'s recommendation, addresses the fourth. | Draft |

