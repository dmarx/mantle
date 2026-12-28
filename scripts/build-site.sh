#!/usr/bin/env bash
# scripts/build-site.sh
# Build a luria record into site/ (in this repository): what the Pages
# workflow runs for this record, what action.yml runs for another, and
# what to run to see a change locally (then `node scripts/serve.mjs`).
# Needs `pip install -e .` and `npm ci`. The intermediate files go to build/.
#
#   scripts/build-site.sh [RECORD_ROOT] [VIEWS]
#
# RECORD_ROOT is the record's repository (default: this one); VIEWS its
# list views (default: RECORD_ROOT/views.yaml).
#
#   1. luria export, in RECORD_ROOT: the record as a database
#   2. mantle.record_meta: what the configuration says each scheme is
#   3. mantle.make_data: the Parquet the lists, documents and graph views
#      read, for the views in VIEWS, stamped with the commit RECORD_ROOT is
#      at (what an answer read from the site is "as of")
#   3a. publish.mjs --pages: views.yaml's `pages`, compositions laid out
#      into site/data/pages for the page to fetch (ADR-026)
#   3b. mantle.manuscripts: the works VIEWS's `manuscripts` names, their
#      chapters, and where each document is cited in them (ADR-023)
#   4. mantle.search.index, then build-bm25.mjs: the Blink8M and BM25
#      indexes, of the fields VIEWS's `search` names (ADR-021) (the model is downloaded to models/ the first time)
#   5. build.mjs: the page, beside the engine it loads, and, when STRATA_G
#      names a built strata-g, the graph page (graph-app.mjs)
set -euo pipefail
MANTLE="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "${1:-$MANTLE}" && pwd)"
VIEWS="$(realpath "${2:-$ROOT/views.yaml}")"
if [ -n "${STRATA_G:-}" ]; then export STRATA_G="$(cd "$STRATA_G" && pwd)"; fi
cd "$MANTLE"
mkdir -p build
(cd "$ROOT" && luria export -o "$MANTLE/build/record.sqlite")
python -m mantle.record_meta --root "$ROOT" --out build/record-meta.json
python -m mantle.make_data --db build/record.sqlite --meta build/record-meta.json --views "$VIEWS" --out site/data --root "$ROOT"
rm -rf site/data/pages
node scripts/publish.mjs --data site/data --pages site/data/pages
python -m mantle.manuscripts --root "$ROOT" --views "$VIEWS" --meta build/record-meta.json \
  --db build/record.sqlite --out site
python -m mantle.search.index --db build/record.sqlite --out site/search --corpus build/corpus.json \
  --views "$VIEWS" --meta build/record-meta.json
node scripts/build-bm25.mjs --corpus build/corpus.json --out site/search
node scripts/build.mjs
