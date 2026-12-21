### Fixed

- duckdb-views spike: a data file the server would not serve was reported as
  "Failed to open file", then on every later visit as "No files found that
  match the pattern". Now the page says which file, and what the server
  answered (HTTP 404), and it re-registers the file so a retry works once
  the data is back.
