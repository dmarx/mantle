// experiments/duckdb-views/src/core/fetch-failure.js
// Why a query over the site's data files failed, in words a reader can act
// on (ADR-008: fetching is honest about why it failed). DuckDB reports a
// file it could not fetch as "Failed to open file", or, once it has given
// up on one, as "No files found that match the pattern" — neither says
// that the server answered 404. So after a failed query the page asks the
// server about each file the query named, and says what it answered.

/**
 * @param {Error} error  what DuckDB threw
 * @param {{file: string, url: string, status: number | null}[]} checked  each file the query read, with the
 *   HTTP status a HEAD request got for it (null when the request itself failed)
 * @returns {Error} the files the server would not serve, by status; or DuckDB's error when it served them all
 */
export function explain(error, checked) {
  const bad = checked.filter((c) => c.status === null || c.status < 200 || c.status >= 300);
  if (bad.length === 0) return error;
  const each = bad.map((c) => `${c.file} (${c.status === null ? "no response" : `HTTP ${c.status}`})`);
  const where = new URL(".", bad[0].url).href;
  return new Error(`the site did not serve ${bad.length === 1 ? "a data file" : `${bad.length} data files`} ` +
    `this page reads: ${each.join(", ")}, from ${where}. The data may have been taken down or replaced ` +
    `by another deployment; reloading will not help until it is back.`);
}
