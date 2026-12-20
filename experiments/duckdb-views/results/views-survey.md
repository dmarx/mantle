<!-- experiments/duckdb-views/results/views-survey.md -->
# Which of nucleation's views could views.yaml express? (2026-12-20)

`views.yaml` declares, per scheme, a list: columns, sorts, and filters on
single-valued vocabulary fields, one filter at a time. Each sort and
filter is a ranked copy, so a page is a rank range (README, "How a page
stays bounded"). This survey checks that against every view nucleation's
`luria.yaml` declares, to see what the config would have to grow into.

| Tier | Views | Expressed now? | What it would need |
|---|---|---|---|
| Scheme indexes (`render: index`) | 15 schemes | **Yes**: all 16 schemes browse, with their own titles, blurbs and value meanings | luria's index also groups by its axis field (the tag blocks): a many-valued filter |
| Scheme as one document (`render: document`) | DP | As a list only | Reading every body on one page: a document view, not a list |
| Filtered or per-term lists | `backlog` (7 pages, one per `lead-methods` term), `backlog-index`, `style-guide`, `works`, and the tag and value pages | **No** | (1) **many-valued filters** (`method`, `tags`, `works`, `line`): a document in several groups; (2) **fixed predicates** (`status = Open`, a status group such as `in_force`); (3) **compound sorts** (priority, then urgency order, then code); (4) a **limit** (top 15); (5) **per-term counts** (`works`) |
| Graph-shaped | `line` (27 pages), `work` (33), `current-account`, `dialectic`, `readings-by-line`, the `argued_for` pattern page, 5 chains | **No** | Walks over links: inbound `concludes`, `undercuts`, `grounds`, transitive chains. A different mechanism |
| Not record views | `brief` / `briefs-index` (worker briefs), the three journals' books | — | Briefs compose files outside the record; journals are a dated list the export already carries (`journal_entries`) |

## What this says

- **The list config covers the shape every scheme has, and none of the
  views a project wrote for itself.** Every nucleation-specific view is in
  the last three rows.
- **Many-valued filters are the next step for lists.** One mechanism, a
  copy ranked by (value, sort) holding a row per value a document has,
  would give tag pages, the backlog per method, the style guide (tag
  `style`) and luria's axis blocks. It costs a copy per value a document
  carries: here 2.6 tags per tagged document (10 at most), and 1.4 to 1.8
  values of `method`, `line` and `works`, so such a copy is about 1.5 to 2.6
  times the rows of an ordinary one.
- **Graph-shaped views are luria's to render.** luria already renders
  them as markdown, and a document page here already renders markdown.
  Serving those pages as rendered, as ADR-001's first increment planned,
  is cheaper than a second graph engine in the browser. Querying the links
  shards with DuckDB could do one-hop views (`dialectic` is about that),
  but not chains.
- **The export lacks what a view needs to describe itself.** Scheme titles
  and blurbs, value labels and meanings, and field defaults are all in the
  configuration, not the export. `record_meta.py` reads them with luria's
  loader as a stand-in. Without the defaults, LEAD's 459 leads with no
  `priority` sorted last; luria reads them as 50.
