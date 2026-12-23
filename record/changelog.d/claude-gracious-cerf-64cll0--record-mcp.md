### Added

- A record server (`src/mcp/`, [ADR-024](record/decisions.d/ADR-024.md)): an MCP server that answers an agent from a published mantle site, or a local build, with the site's own search and queries. Tools: `search` (Blink8M or BM25, with the site's scheme, boost, near/hops, like and paging), `show`, `links` (both directions), `list`, `terms` and `graph`. Every answer says which build it is as of. Run it with `node src/mcp/server.js --source <site URL or build directory>`; the README says how to register it.
- `data/manifest.json` says which build it is: `build` holds the commit the record was built at, with its date, and the export's time and luria version.

### Changed

- `src/search.js`'s `connect` takes an optional `fetch`, so the same search runs outside a browser.
