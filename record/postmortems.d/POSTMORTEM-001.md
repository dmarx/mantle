---
number: 1
status: Draft
title: 'The record site served the wrong thing for 4 h 29 min, twice over, with every run green'
tags:
- process
- product
date: '2026-12-21'
reviews:
- ADR-011
- ADR-004
prompted:
- ADR-004
- ADR-015
pull_requests:
- https://github.com/dmarx/mantle/pull/26
- https://github.com/dmarx/mantle/pull/27
- https://github.com/dmarx/mantle/pull/22
discussions:
- https://claude.ai/code/session_01HcmtbrjRasC4ZNQP1vVj2r
summary: >-
  From 02:22:37 to 06:51:39 UTC on 2026-12-21 the site was wrong, with every
  run green. First the spikes' leftover gh-pages branch overwrote the
  Actions deploy. Then, after a one-line fix in my report, a branch source
  published the unbuilt page, which sat at a blank loading. Causes: two
  publishers, nothing checking the published site, a UI instruction without
  the control or the wrong value, and a page that couldn't report its own
  failure. [ADR-015](../decisions.d/ADR-015.md) and dmarx/mantle#27 address three; [ADR-004](../decisions.d/ADR-004.md) v2, from
  [RETRO-001](../retrospectives.d/RETRO-001.md)'s recommendation, addresses the fourth.
---

# POSTMORTEM-001: The record site served the wrong thing for 4 h 29 min, twice over, with every run green

## What happened

The record site at https://dmarx.github.io/mantle/ was wrong for 4 h 29 min
on 2026-12-21, from 02:22:37 to 06:51:39 UTC, in two different ways. Every
workflow run in that time was green. Times are from GitHub's deployments
and workflow runs.

- **01:02:08:** the Pages workflow ([ADR-011](../decisions.d/ADR-011.md)) deploys `main`'s build. The
  site works.
- **02:22:37:** a deployment from the `gh-pages` branch replaces it. That
  branch was the spikes' publisher before [ADR-011](../decisions.d/ADR-011.md). Its last commit is
  2026-12-20 23:32:52, so a push didn't start this deployment, and what did
  is unknown. The root now serves the spikes' "mantle experiments" index.
- **Before 06:34:** during the design review ([RETRO-001](../retrospectives.d/RETRO-001.md)), I find the root
  serving the experiments index, with `app.js` and the manifest returning
  404. I report it, with the fix as one clause: "set Settings → Pages →
  Source to GitHub Actions". The devlog entry of 06:34 records it.
- **06:40:23 to 06:41:11:** the owner changes the setting. GitHub's
  built-in "pages build and deployment" job then publishes `main` as a
  branch: the repository's files as they are. The site now serves the
  unbuilt `index.html`, with no `app.js`, data or wasm. The page sits at a
  blank "loading" ([DP-007](../../docs/design-principles.md#dp-7)).
- **Shortly after:** I find the second breakage by loading the site again
  after the owner reported it fixed, and confirm it: the served
  `index.html` is byte-identical to `main`'s source file. My report names
  the control and the value to choose this time.
- **06:50:42 to 06:51:39:** with the source now GitHub Actions, I start the
  Pages workflow by hand, since `main` hadn't changed. Browse, a list, a
  document and a search render, with no failed requests.

## Why

1. **Two publishers.** [ADR-011](../decisions.d/ADR-011.md) moved publishing to an Actions workflow but
   left the `gh-pages` branch in place, and nothing said the old way had to
   go. When anything deploys that branch, it silently wins until the next
   workflow run.
2. **Nothing looked at the published site.** [ADR-011](../decisions.d/ADR-011.md)'s workflow ends at
   `deploy-pages`. A green run means an upload was accepted, not that a
   visitor can read the record ([DP-009](../../docs/design-principles.md#dp-9)). Both breakages were green, and
   both were found only because someone happened to look.
3. **A fix in someone else's UI, written as an aside.** "Set Source to
   GitHub Actions" named the setting but not the control, and not the
   choice that looks right but isn't. The settings page puts a branch
   picker right beside the source. The second breakage followed directly
   from that line (devlog note of 2026-12-21 07:00).
4. **The page couldn't say what was wrong.** With `app.js` missing, nothing
   ran to report it, so the page was blank, not wrong in a way that names
   its cause.

## What it cost

- The site served the wrong thing for 4 h 29 min: 4 h 18 min of the spikes'
  index, then the blank page until the fix. No visitor report reached the
  project, and how many visitors there were isn't known.
- The owner changed a setting twice, and the second change made things
  worse for 10 min.
- No data was lost. `gh-pages` still exists; tagging and deleting it waits
  on the owner, because this session can't write tags.

## What changes

- **[ADR-015](../decisions.d/ADR-015.md)**, filed in dmarx/mantle#26: one publisher (Pages source =
  GitHub Actions, no `gh-pages` branch) and a `verify` job that opens the
  deployed site in Chromium and fails the run if it doesn't render. It was
  fired against both of this incident's failure modes before being relied
  on. It addresses causes 1 and 2.
- **dmarx/mantle#27:** the page says why when its script fails to load
  ("This page couldn't start: app.js did not load…"). It addresses cause 4.
- **Cause 3 is [RETRO-001](../retrospectives.d/RETRO-001.md)'s first recommendation:** revise [ADR-004](../decisions.d/ADR-004.md) so that a
  fix for the owner to make in a UI names the control, the value, and the
  wrong value, and its result is checked once the owner says it's done.
  Filed at the owner's request as [ADR-004](../decisions.d/ADR-004.md) v2 ("When the owner acts").
- **Still open:** tag `gh-pages` as `archive/gh-pages-spikes`, then delete
  the branch (owner). And what started the 02:22:37 deployment is unknown.
  The `verify` job would catch a recurrence only at the next deploy. A
  scheduled check would catch it sooner, which [ADR-015](../decisions.d/ADR-015.md) leaves for when it
  is worth its cost.
