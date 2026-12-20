// experiments/duckdb-views/src/core/precomputed.js
// A view page from files the build wrote, with no query engine. For each
// filter (every row, or one status) and each sort a view declares, the
// build stores the rows in ascending order, cut into fixed pages:
//
//   pages/<filter>/<sort>/<n>.json      n = 1, 2, …
//
// A descending page is the same rows read from the end, so it is assembled
// from at most two stored pages rather than stored twice. What a page
// costs is then one or two files of `pageSize` rows, whatever the record's
// size (mantle ADR-001, R3).

/** The path segment a status's pages are stored under ("" is every row). */
export function filterSlug(status) {
  return status ? status.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "all";
}

/**
 * Which stored files a page needs, and how to cut its rows from them.
 * `state` is { sort, dir, page, status }; `manifest` is what the build wrote.
 */
export function pagePlan(manifest, state) {
  if (!manifest.sorts.includes(state.sort)) {
    throw new Error(`sort \`${state.sort}\` is not one the build wrote pages for (${manifest.sorts.join(", ")})`);
  }
  const slug = filterSlug(state.status);
  const filter = manifest.filters[slug];
  if (!filter) throw new Error(`status \`${state.status}\` has no pages; the build wrote ${Object.keys(manifest.filters).join(", ")}`);
  const size = manifest.pageSize;
  const total = filter.count;
  const pages = Math.max(1, Math.ceil(total / size));
  if (state.page > pages) throw new Error(`page ${state.page} is past the last page, ${pages}`);

  // The page's rows as a range [lo, hi) of ascending positions.
  let lo = (state.page - 1) * size;
  let hi = Math.min(lo + size, total);
  const reverse = state.dir === "desc";
  if (reverse) [lo, hi] = [total - hi, total - lo];
  if (hi <= lo) return { files: [], skip: 0, take: 0, reverse, total, pages };

  const first = Math.floor(lo / size);
  const last = Math.floor((hi - 1) / size);
  const files = [];
  for (let p = first; p <= last; p++) files.push(`pages/${slug}/${state.sort}/${p + 1}.json`);
  return { files, skip: lo - first * size, take: hi - lo, reverse, total, pages };
}

/** The page's rows, from the stored pages `pagePlan` named, in their order. */
export function assemble(plan, stored) {
  const rows = stored.flat().slice(plan.skip, plan.skip + plan.take);
  return plan.reverse ? rows.reverse() : rows;
}

/**
 * The stored pages holding the rows at some ordinals (positions in key
 * order, as the index records them), and where each row sits. A search
 * finds ordinals with the engine; its rows come from the pages every other
 * state reads, not from a second file of whole rows.
 */
export function rowsPlan(manifest, ordinals) {
  if (!manifest.sorts.includes(manifest.key)) {
    throw new Error(`the build wrote no pages in key \`${manifest.key}\` order, which a search reads its rows from`);
  }
  const files = [];
  const at = new Map();
  const picks = ordinals.map((o) => {
    if (!Number.isInteger(o) || o < 0 || o >= manifest.filters.all.count) {
      throw new Error(`ordinal ${o} is not a row of this view (0–${manifest.filters.all.count - 1})`);
    }
    const file = `pages/all/${manifest.key}/${Math.floor(o / manifest.pageSize) + 1}.json`;
    if (!at.has(file)) at.set(file, files.push(file) - 1);
    return [at.get(file), o % manifest.pageSize];
  });
  return { files, picks };
}

/** The rows `rowsPlan` located, from its files' contents, in order. */
export const pick = (plan, stored) => plan.picks.map(([f, i]) => stored[f][i]);
