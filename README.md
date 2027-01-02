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
(Blink8M), by keyword (BM25) or both (hybrid), all run in the visitor's browser.

## Layout

- `src/`: the page. `main.js` routes and renders; `engine.js` runs
  DuckDB-WASM over the site's Parquet; `search.js` is the search;
  `core/` is the logic, free of the DOM and unit-tested ([ADR-007](record/decisions.d/ADR-007.md)).
  `mcp/` is the record server, which runs the same search and queries in
  Node for an agent ([ADR-024](record/decisions.d/ADR-024.md)).
- `mantle/`: the build, a Python package. `record_meta.py`, `views.py`,
  `terms.py` and `make_data.py` turn a `luria export` into the Parquet
  the lists, term indexes and documents read; `graph_sql.py` and `graph_data.py` the graph views
  ([ADR-010](record/decisions.d/ADR-010.md)); `search/` the search index.
- `action.yml`: the GitHub Action that builds a record's site, used by
  this repository's Pages workflow and by any record's.
- `scripts/`: `build-site.sh` builds a record's site (this one by
  default), as the action does; `build.mjs` bundles the page; `dev.mjs` shows a change as it is made; `serve.mjs` serves `site/`
  the way Pages does; `check-graph.mjs` and `check-search.mjs` check a
  built site against Node and the Python reference; `publish.mjs` writes
  the markdown files a record's `views.yaml` binds ([ADR-025](record/decisions.d/ADR-025.md)); `templates.mjs`
  compiles the MDX templates a page or a file is laid out from ([ADR-tmpy9oim](record/decisions.d/ADR-tmpy9oim.md)).
- `templates/`: the pages every site has, each a template. A site puts its own in
  place of one, built on mantle's or changed from it, by naming it in `views.yaml`
  ([ADR-tmpu7xfp](record/decisions.d/ADR-tmpu7xfp.md)).
- `src/components/`: what a template imports from `"mantle"`, and its types, which
  the build checks a site's templates against ([ADR-tmpda44v](record/decisions.d/ADR-tmpda44v.md)).
- `tests/`: pytest for `mantle/`, vitest for `src/`.
- `views.yaml`: which columns, sorts and filters this record's lists
  have, which fields get a term index ([ADR-019](record/decisions.d/ADR-019.md)), and which fields search
  reads ([ADR-021](record/decisions.d/ADR-021.md)), and which manuscripts it publishes, with each document's
  "Cited in" ([ADR-023](record/decisions.d/ADR-023.md)), and which markdown files mantle writes into the
  record, with the queries their passages name ([ADR-025](record/decisions.d/ADR-025.md)),
  and what the graphs on a document's page, a chapter or a composition show ([ADR-029](record/decisions.d/ADR-029.md)),
  and whether a reader can talk to the record ([ADR-037](record/decisions.d/ADR-037.md)).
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

To see changes to a record or its templates as you save them, in place of the last two ([ADR-tmplhll7](record/decisions.d/ADR-tmplhll7.md)):

```bash
npm run dev PATH/TO/RECORD
```

After a change to the page's own code, this alone rebuilds it over the data already in `site/`:

```bash
node scripts/build.mjs --root PATH/TO/RECORD
```

```bash
python -m pytest && npm test
```

## Changing a site's pages

[DOC-002](record/docs.d/DOC-002.md) is the guide: change one of mantle's pages on your site, or add one
of your own. It is also in the Docs part of [mantle's site](https://dmarx.github.io/mantle/#/doc/DOC-002).

## Publishing another record

A luria record builds its site with the action, after checking itself out
and setting up Python 3.12 and Node 22, and publishes
`steps.mantle.outputs.path` (action.yml has the whole example). Its list
views and term indexes go in its own `views.yaml`. Locally, from this repository:

```bash
scripts/build-site.sh PATH/TO/RECORD
```

A record whose `views.yaml` binds `files` (a composition of its passages,
such as its CLAUDE.md) has them written into it from the same build:

```bash
node scripts/publish.mjs --data site/data --root PATH/TO/RECORD
```

`--check` exits 1 when a file on disk differs from what would be written.
`--parity` compares below each side's first-line `GENERATED` stamp, which is
how a file luria still writes is checked against mantle's ([ADR-010](record/decisions.d/ADR-010.md) point 4).

`--only BINDING[,BINDING...]` writes or checks just those bindings' files,
and sweeps orphans only from their directories. `--out DIR` writes under DIR
instead of the record, still reading stubs from `--root`; each file's links
are written for where it lands under `--root`, so `DIR/docs/x.md` is byte for
byte the record's `docs/x.md`, and its relative links resolve from the record,
not from DIR. `--preview` re-marks the copies' GENERATED stamps, so a copy
committed to a branch isn't taken for an orphan by luria's lint
([ADR-033](record/decisions.d/ADR-033.md)). The `publish` action takes the
same as `only`, `out` and `preview`.

### Previewing what a branch changes (a burn preview)

`mantle.affected` lists the bindings a branch could change, from the
branch's own export, record-meta and views.yaml (the first three steps of
`build-site.sh`), and the base's configuration:

```bash
ONLY=$(python -m mantle.affected --db build/record.sqlite --meta build/record-meta.json \
  --views PATH/TO/RECORD/views.yaml --root PATH/TO/RECORD --base origin/main)
[ -n "$ONLY" ] && node scripts/publish.mjs --data site/data --root PATH/TO/RECORD \
  --only "$ONLY" --out PATH/TO/RECORD/burn --preview
```

Then `git diff --no-index PATH/TO/RECORD/docs PATH/TO/RECORD/burn/docs`, or
commit `burn/` for a reviewer to read. The list over-approximates: a binding
listed that comes out unchanged costs one file. Check that it isn't empty
first: the action reads an empty `only` as every binding. Leave `--preview`
off to diff byte for byte against the record's own files.

## Querying a record from an agent (MCP)

`src/mcp/` is an MCP server that answers from a published mantle site, or
a local build of one, with the site's own search and queries ([ADR-024](record/decisions.d/ADR-024.md)). It
gives the site's answers: the same rankings, the same filters, and links
from both ends, including the inbound links no source file records. Its
tools are:

- `search`: by meaning (`blink8m`), keyword (`bm25`) or both (`hybrid`), with the site's
  `scheme`, `boost`, `near` and `hops`, `like`, and `page`;
- `show`: a document's frontmatter and body;
- `links`: a document's typed links, both ways;
- `list`: the record's views, or a page of one, filtered as on the site;
- `terms` and `graph`: term indexes and graph views.

Every answer carries `asOf`, the build it was read from.

Run it from a checkout (after `npm ci`), or without one through `npx`:

```bash
node src/mcp/server.js --source https://dmarx.github.io/nucleation/
```

```bash
npx -y -p github:dmarx/mantle mantle-mcp --source https://dmarx.github.io/nucleation/
```

`--source` (or `MANTLE_SOURCE`) is a site's URL or a build directory, such
as the `site/` that `scripts/build-site.sh` writes. A site's files are
cached under `MANTLE_CACHE` (default `~/.cache/mantle-mcp`), one directory
per build, and the last two builds are kept. The server re-checks the
site for a newer build every `MANTLE_REFRESH` seconds (default 300). It
speaks MCP over stdio, so the client starts it.

**Claude Code.** Register one server per record. Add `--scope user` to
have it in every project, or `--scope project` to share it through the
project's `.mcp.json`:

```bash
claude mcp add nucleation -- npx -y -p github:dmarx/mantle mantle-mcp --source https://dmarx.github.io/nucleation/
```

```bash
claude mcp list
```

`claude mcp list` should show the server as Connected. Its tools are then
`mcp__nucleation__search` and so on.

**Other MCP clients** (Claude Desktop, Cursor, and others that read an
`mcpServers` file) take the same command as JSON:

```json
{
  "mcpServers": {
    "nucleation": {
      "command": "npx",
      "args": ["-y", "-p", "github:dmarx/mantle", "mantle-mcp", "--source", "https://dmarx.github.io/nucleation/"]
    }
  }
}
```

From a checkout, use `"command": "node"` and
`"args": ["/path/to/mantle/src/mcp/server.js", "--source", "…"]`.
`github:dmarx/mantle` follows `main`; to pin a version, add `#<commit>`.

## The record

This project keeps its memory in a Luria record: decisions in
`record/decisions.d/`, principles in `record/principles.d/`, changelog
fragments in `record/changelog.d/` and the devlog in `record/devlog.d/`. The
generated views under `docs/` are built by CI on `main`. See
[CLAUDE.md](CLAUDE.md) for the working rules.
