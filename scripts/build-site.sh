#!/usr/bin/env bash
# scripts/build-site.sh
# Build this repository's record into site/: what the Pages workflow runs,
# and what to run to see a change locally (then `node scripts/serve.mjs`).
# Needs `pip install -e .` and `npm ci`. The intermediate files go to build/.
#
#   1. luria export: the record as a database
#   2. mantle.record_meta: what the configuration says each scheme is
#   3. mantle.make_data: the Parquet the lists, documents and graph views
#      read, for the views in views.yaml
#   4. mantle.search.index, then build-bm25.mjs: the Blink8M and BM25
#      indexes (the model is downloaded to models/ the first time)
#   5. build.mjs: the page, beside the engine it loads
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build
luria export -o build/record.sqlite
python -m mantle.record_meta --root . --out build/record-meta.json
python -m mantle.make_data --db build/record.sqlite --meta build/record-meta.json --views views.yaml --out site/data
python -m mantle.search.index --db build/record.sqlite --out site/search --corpus build/corpus.json
node scripts/build-bm25.mjs --corpus build/corpus.json --out site/search
node scripts/build.mjs
