# CLAUDE.md

**Before anything else, read
[the design principles](docs/design-principles.md) in full.** They are the
standing values every choice in this project is judged against; the rest of
this file, and the record itself, assume you hold them. Read them
immediately after finishing this file, before any other code or
documentation in this repository.

**Before you say a feature doesn't exist, or propose a new mechanism,
search for it.** In one session, seven features nearly rebuilt already existed in
luria or mantle ([RETRO-003](record/retrospectives.d/RETRO-003.md)). Search the record by meaning with mantle's
record server ([ADR-024](record/decisions.d/ADR-024.md)), an MCP server over any published site, no build
needed:

```bash
node src/mcp/server.js --source https://dmarx.github.io/luria/    # or /mantle/, /nucleation/
```

Its tools are `search` (by meaning or keyword), `show`, `links`, `list`,
`terms` and `graph`. Without an MCP client, build the site and query it from
the terminal:

```bash
scripts/build-site.sh PATH/TO/record    # luria's own record: prefix PYTHONPATH=PATH/TO/luria
python -m mantle.search.reference site/search "the need, in plain words"
```

Then search the source and docs of luria and mantle for the need's nouns, and
say what you searched. A search that finds nothing is not proof of absence:
on 2026-12-31 it answered about one need in four, and configuration and
environment variables are often described only in the reference
(`luria --help`, luria's configuration docs), not in a decision.

This project keeps its memory in a Luria record — decisions, principles, a
changelog and a devlog — scaffolded, generated and linted by the `luria`
CLI. This file is a map, not a copy
([LU-ADR-037](https://github.com/dmarx/luria/blob/main/record/decisions.d/ADR-037.md)):
the doctrine lives one link away and the current command surface lives in
`luria --help`. When this file disagrees with either, this file is the one
that's wrong.

- **Run `luria --help`** for what the CLI does today; every command takes
  `--help` **straight after its name** (`luria link --help`). After any
  other flag (`luria link --fix --help`) the command runs first.
- [This project's docs](docs/README.md) — the generated views: the decision
  record, the principles, the devlog books, the status reports.
- [Project memory: how a repo thinks](https://github.com/dmarx/luria/blob/main/docs/project-memory.md)
  — the doctrine behind the layout: the four layers, what files where, how
  the record is revised.
- [Comment directives](https://github.com/dmarx/luria/blob/main/docs/directives.md)
  — the acknowledgement vocabulary (`pattern-ok:` and friends), wikilinks,
  and fixture codes.
- [Configuration](https://github.com/dmarx/luria/blob/main/docs/configuration.md)
  — every `luria.yaml` key, generated from Luria's own schema. Read this
  before assuming the record can only hold decisions: schemes, fragment
  directories, journals and remotes are families this project names, and
  `luria.yaml` is where its shape is decided.

Four ground rules, terse enough to restate:

- **Work goes to a branch and a pull request, never straight to the default
  branch** — the record is the deliverable, and it needs a chance to be read
  before it becomes what the project believes.
- **File the fragment in the same contribution as the work** (`luria new`):
  a fact filed while its context is loaded costs a paragraph; re-derived
  cold, it costs a session.
- **Never hand-write a link target.** Write the bare code and let `luria
  link --fix` spell the target: record prose is rendered into views in
  *other directories*, so a target has to resolve from where the text
  lands, not where it lives — only the fixer knows that frame. Want prose
  as the label? That's `[[FX-ADR-001|a labeled wikilink]]`, still the fixer's
  job. A hand-written target that looks right here is wrong somewhere.
- **A guard that keeps catching you is a bug report about the workflow.**
  One catch is the net working; the same catch again means the hazard is
  upstream — a practice, a missing affordance, an undocumented rule — and
  the fix is to remove what *generates* the mistake, not to keep thanking
  the net. Quiet guards are the goal; a busy one is compensating for
  something.

## Working with the owner

The rules are [ADR-004](record/decisions.d/ADR-004.md); the reasons are there too.

- **Stop on what is hard to undo**, CRM style: what you were about to do,
  the concern, your recommendation, and that you are waiting. Carry on with
  the rest of the turn.
- **A go-ahead covers the whole message it answers**, and adopts the lean
  you stated. **When a hold the owner set lifts, take the step** in that
  turn.
- **When the owner has to act** (a setting, a command you can't run), name
  the place, the control, the value, and the wrong value beside it, and
  check the result once they say it's done.
- **Don't suggest archiving the session**, or ending it. That is the
  owner's call, made when they are done.
- **Report from ground truth.** PR and CI state, test results, sizes, times
  and site behaviour are fetched right before you state them. Durations come
  from timestamps, with their unit.
- **Think out loud.** Say what you are doing and why, relay what delegated
  work found (and where it strayed from its brief), and close a batch with a
  summary ([SOP-001](record/procedures.d/SOP-001.md)).

## Units of work

The rules are [ADR-005](record/decisions.d/ADR-005.md); the steps are [SOP-002](record/procedures.d/SOP-002.md).

- **A session has one branch and one pull request into `main`**, which the
  owner reviews as a sequence of commits and merges with a merge commit,
  never a squash.
- **Each logical unit gets its own branch and pull request into the session
  branch.** Cut it from the session branch's current head, never from another
  unit's branch. Squash-merge it there when it is green.
- **A new decision, principle or SOP carries its first application.** One
  adopted from a sibling record cites its use there instead.
- **Push as you go.** Leave the record's repair and lint to CI's docs-check,
  and pull before each push. Run typecheck and unit tests locally.
- **Long or delegated work persists as it goes**: on its branch from the
  first step, pushed after each one, with its brief in the repository.

## Where code goes

Practice how you play: [DP-015](docs/design-principles.md#dp-15) is the principle, [ADR-012](record/decisions.d/ADR-012.md) and [ADR-013](record/decisions.d/ADR-013.md)
the decisions. The layout is in [the README](README.md#layout).

- **A feature experiment is a branch, built where the feature will
  live**: in `src/`, `mantle/`, `scripts/` and `tests/`, with the build and
  the tests it would have, behind whatever lets the owner see it. The open
  pull request is the experiment; merging adopts it; closing rejects it.
  Adopting a feature should be a merge, never a move. Never develop a
  feature in a directory of its own.
- **`experiments/` is for measurements**, not features: results a decision
  cites, and harnesses that compare alternatives or measure the product,
  kept if they will be rerun. They import the main tree; the main tree
  never imports them.
- **An experiment's answer goes in the record**, in the decision or devlog
  entry filed with the pull request that settles it.

## Documentation

Guides for people who use mantle are DOC documents in `record/docs.d/`, which
mantle writes to `docs/` and shows on its site. Edit the document, never the
file, list it in [DOC-001](record/docs.d/DOC-001.md), and follow it on a new record before filing it. When
what `"mantle"` gives a template changes, [DOC-002](record/docs.d/DOC-002.md) changes with it
(`tests/guide.test.js`). The rules are [ADR-tmphed5u](record/decisions.d/ADR-tmphed5u.md).

## Retrospectives

The process is [ADR-002](record/decisions.d/ADR-002.md), adopted from nucleation.

- `record/retrospectives.d/`: RETROs, reviews of how a change or a stretch of
  work went, including what went right. `record/postmortems.d/`:
  POSTMORTEMs, rarer, reviews of something that went wrong. Both `review`
  the decisions involved, link the pull requests, and name in `prompted` the
  decisions their recommendations become.
- **File notes as the work goes.** When something seems to be going right or
  wrong and worth revisiting, file a devlog entry tagged `retro` (`luria new
  devlog`) in the pull request it concerns. Say what happened, why it seems to
  work or not, and any wrong theory and how it was found out. Going right is
  worth a note as much as going wrong. No asking needed.
- **Earmarks.** When the owner says something is for the retro, in any
  words, file a note tagged `retro` and `earmarked` at once. Quote the
  earmark and say where it was made. The next RETRO answers each one by name.
- **When a batch closes, check the triggers** and say which are met:
  - a RETRO for a contract change that has been used, five or more pull
    requests in a session, a release, or a site moving onto mantle;
  - a POSTMORTEM only for harm that got past review: a broken release or
    published site, or a revert on the default branch. A decision revised
    soon after landing, repeated CI failures or a near-miss is a `retro`
    note, not a POSTMORTEM.

  The owner decides whether to write it; never file one unasked. The steps
  are [SOP-001](record/procedures.d/SOP-001.md).

## Procedures

`record/procedures.d/` holds SOPs, step-by-step instructions for processes
run more than once ([ADR-003](record/decisions.d/ADR-003.md)). Each names the decisions it carries out in
`implements`.

- **When a task matches an Active SOP's `when`, follow it**, and report any
  step that didn't hold.
- **A run that shows a step is wrong fixes the SOP in the same pull
  request**: bump `version`, and add a `history` entry saying what the run
  found.
- **A new recurring process gets an SOP** (`luria new sop`). Don't write its
  steps into an ADR body or restate them here.

<!-- Optional: a hands-free regime (luria's decision on it, in its record). Uncomment once the project
     has an integration branch that only a promotion carries to the default
     branch, and a decision of its own adopting this.

- **The hands-free regime, when the owner switches it on.** It is on until
  switched off; a new session starts off. While it is on: file what the
  work develops as it goes, one commit per turn; when a turn has several
  readings, file each as an alternative; answer first, then report what was
  filed; merge into the integration branch when checks pass; revert when
  the owner interjects. Status changes, new decisions, configuration, CI,
  anything sent outside and the promotion to the default branch still wait
  for the owner. Suggest switching off when going on would be awkward.
-->
