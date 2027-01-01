# Brief: targeted publish (dmarx/mantle#128, first stage)

Delegated unit of session branch `claude/exciting-hamilton-y9uhqv`; unit branch
`claude/exciting-hamilton-y9uhqv--targeted-publish`, PR into the session branch.

Read the issue and both comments first. Follow CLAUDE.md and the design
principles: TDD (pytest, vitest), files under ~500 lines, a changelog fragment
(`luria new changelog`), `luria lint` clean, no generated `docs/` committed.

## Scope (first stage; say so in the PR and stop there)
1. `scripts/publish.mjs --only <binding>[,<binding>...]`: write/check only those
   bindings' files; orphan removal limited to the selected bindings'
   directories. An unknown binding name is an error naming the known ones.
2. `--out <dir>`: write under a separate directory while still reading sources
   (e.g. `README.stub`) from `--root`. Links are written for where the file
   lands as if under `--root` (same relative depth as the normal output).
   Document this.
3. List which bindings a change affects, as a static over-approximation: each
   binding's read set (root passage and parts, queries named, tables those
   queries read, schemes those tables filter on, config files for
   config-describing layouts such as `record` on luria.yaml, and every binding
   on its own views.yaml entry). Given changed paths (e.g. `git diff
   --name-only BASE...HEAD`), print the affected bindings. Python CLI via
   `fire`. Content-digest comparison through luria's `luria/fact_cache.py` is
   the later stage: mention, don't build.
4. `publish/action.yml`: `only` and `out` inputs, passed through.
5. An ADR for the capability, citing the issue, with its first application.
6. A short recipe where mantle documents publish usage: a "burn preview",
   affected bindings → `publish --only --out burn/`.

## Verify on a real record
nucleation branch `claude/exciting-hamilton-y9uhqv--account-summaries` vs
`origin/staging` (in a scratch worktree): generated files that change are
`docs/current-account.md` and `docs/record.md`. The affected list must include
`current-account` and `record` (report extras). `publish --only
current-account,record --out DIR` must reproduce both byte-identically to a
full publish of that tree.

## Report
PR URL, what was built, pytest/vitest counts before and after, the nucleation
result with the exact affected list, and any deviation from this brief.
