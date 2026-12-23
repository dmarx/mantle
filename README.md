<!-- README.md -->
# mantle

Like Quartz but better. Designed around [Luria](https://github.com/dmarx/luria)
deployment, but usable without Luria.

mantle publishes a large tree of interlinked markdown as a static site. It
deploys a small shell and a manifest of the tree, and the visitor's browser
fetches and renders each page when it is opened. Publishing costs what the
tree's metadata costs, not what every rendered page costs. Why, and what that
has to satisfy: [ADR-001](record/decisions.d/ADR-001.md).

**Status:** an MVP, not released. It builds this record's own site,
published at <https://dmarx.github.io/mantle/> ([ADR-011](record/decisions.d/ADR-011.md)): a list for each
kind of document, every document with its links both ways, graph views
where the record declares chains or patterns, and search by meaning
(Blink8M) and by keyword (BM25), all run in the visitor's browser.

## Layout

- `src/`: the page. `main.js` routes and renders; `engine.js` runs
  DuckDB-WASM over the site's Parquet; `search.js` is the search;
  `core/` is the logic, free of the DOM and unit-tested ([ADR-007](record/decisions.d/ADR-007.md)).
- `mantle/`: the build, a Python package. `record_meta.py`, `views.py`,
  `terms.py` and `make_data.py` turn a `luria export` into the Parquet
  the lists, term indexes and documents read; `graph_sql.py` and `graph_data.py` the graph views
  ([ADR-010](record/decisions.d/ADR-010.md)); `search/` the search index.
- `action.yml`: the GitHub Action that builds a record's site, used by
  this repository's Pages workflow and by any record's.
- `scripts/`: `build-site.sh` builds a record's site (this one by
  default), as the action does; `build.mjs` bundles the page; `serve.mjs` serves `site/`
  the way Pages does; `check-graph.mjs` and `check-search.mjs` check a
  built site against Node and the Python reference.
- `tests/`: pytest for `mantle/`, vitest for `src/`.
- `views.yaml`: which columns, sorts and filters this record's lists
  have, which fields get a term index ([ADR-019](record/decisions.d/ADR-019.md)), and which fields search
  reads ([ADR-021](record/decisions.d/ADR-021.md)), and which manuscripts it publishes, with each document's
  "Cited in" ([ADR-023](record/decisions.d/ADR-023.md)).
- `experiments/`: what each spike measured, and the harnesses that measured
  it. Features are built in the tree above, not here ([ADR-012](record/decisions.d/ADR-012.md)).

## Developing

```bash
pip install -e ".[test]"
```

```bash
npm ci
```

```bash
scripts/build-site.sh
```

```bash
node scripts/serve.mjs 8000 site
```

```bash
python -m pytest && npm test
```

## Publishing another record

A luria record builds its site with the action, after checking itself out
and setting up Python 3.12 and Node 22, and publishes
`steps.mantle.outputs.path` (action.yml has the whole example). Its list
views and term indexes go in its own `views.yaml`. Locally, from this repository:

```bash
scripts/build-site.sh PATH/TO/RECORD
```

## The record

This project keeps its memory in a Luria record: decisions in
`record/decisions.d/`, principles in `record/principles.d/`, changelog
fragments in `record/changelog.d/` and the devlog in `record/devlog.d/`. The
generated views under `docs/` are built by CI on `main`. See
[CLAUDE.md](CLAUDE.md) for the working rules.
