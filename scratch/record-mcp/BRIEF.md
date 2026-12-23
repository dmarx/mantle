# Brief: a record-query MCP server (unit `record-mcp`)

Delegated by the session coordinator on 2026-12-23. Kept in the repository
because delegated work persists its brief on its branch
([NU-ADR-141](https://github.com/dmarx/nucleation/blob/main/record/decisions.d/ADR-141.md), applied here by ADR-005's "persist as you go").
mantle had no place for briefs yet; `scratch/` follows nucleation's.

## Goal (the owner asked for this)

Package "query a published luria record" as an MCP server in mantle, so
that agents can search a record and walk its relations without a checkout.

Motivating case: nucleation (https://dmarx.github.io/nucleation/). Agents
drafting manuscripts kept writing "no entry on the record holds X" from
grep. The site's own data would have answered: the semantic and keyword
search indexes, and the materialized links, which give every derived
relation from both sides though the sources usually record it on one side.

A throwaway prototype (scratchpad `recq.py`) proved the tool surface
(search, links, show). Do not copy its approach: it re-embedded with
model2vec and ran its own BM25 in DuckDB — a second search implementation.

## Design constraint: one authoritative implementation (DP-008)

- Search, both engines, through the browser's code: `src/search.js` and
  `src/core/{bm25,rank,score,wordpiece}.js`. (The Python reference covers
  Blink8M only.)
- A Node MCP server importing `src/core` (and `src/search.js` if it runs
  under Node) is the natural fit; decide after reading the code and record
  why.
- Engines and options exactly as the site: `blink8m` and `bm25`; scheme
  filter, link boost, near/hops, like, paging; and the restrictions
  `src/search.js` enforces (e.g. no boost on BM25). No invented hybrid;
  if one seems worth having, propose it in the record.
- Data: documents `data/documents.<shard>.parquet` sharded by the
  manifest's `documentShards`; links `data/links.<shard>.parquet`; views
  and graphs as the site reads them. Small pinned dependencies.

Tools: `search(query, engine, scheme?, boost?, near?, hops?, like?, page?,
size?)`, `links(code, relation?, direction?)`, `show(code)`, maybe
`list(scheme, status?, ...)` on the site's views.

Every response carries what the answer is "as of" (the build's commit or
date; add it to the build if missing). Source: a site URL or a local build
directory, by argument or environment variable. Cache fetched files on disk.

## Process (SOP-002)

- Unit branch `claude/gracious-cerf-64cll0--record-mcp` from the session
  branch `claude/gracious-cerf-64cll0`. Push as you go.
- Test-driven, vitest/pytest in `tests/`, including a parity test: MCP
  search results equal the site code's on a fixture build, both engines.
- Fire once on the live site and record: search "users' requirements
  develop through use"; links for CLAIM-1611; show CLAIM-241.
- Record: a decision (Proposed or Active per the rules) with this first
  application; a changelog fragment named after the unit branch; a devlog
  note with the live-run results; a README section on running it and
  registering it (`claude mcp add ...` and other clients).
- Run JS and Python suites locally; leave repair and lint to docs-check.
- Unit PR into the session branch; squash-merge when green; then open the
  session PR into `main` with a "waits on the owner" section. Do not merge
  the session PR.

## Also check: WORK missing from nucleation's export

nucleation's manifest lists schemes ADR … THEORY with no WORK, though its
`luria.yaml` gained a WORK scheme today (dir `record/works.d`, output
`docs/works/documents`, render index). Find whether mantle leaves it out
(a scheme list, a views config) or the site predates the scheme (deploys
are gated to one per two hours). If mantle is the cause, fix it in a
separate unit branch with its own PR into the session branch.

## Progress

- [x] brief pushed
- [x] build stamp in `data/manifest.json` (`make_data --root`), `search.js` takes a `fetch`
- [x] `src/mcp/` (source, engine, record, protocol, server) with tests; parity fired by sabotage
- [x] live run on nucleation (devlog 2026-12-23), through Claude Code too
- [x] WORK: not mantle. On nucleation's `staging` only; Promote failed at lint (devlog)
- [x] ADR-024 (Proposed), changelog fragment, devlog, README
- [ ] unit PR, checks, squash-merge; session PR
