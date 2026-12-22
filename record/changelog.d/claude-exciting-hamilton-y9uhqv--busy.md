### Changed

- While a page is on its way, the dot beside the site's name turns into a spinning ring (after 150 ms, so a quick page shows none; a still ring where the reader asks for reduced motion).

### Fixed

- A failed download of the search index, which starts in the background when the search box is focused, no longer empties the page being read with "This page could not be shown".
- A file that failed to download once is fetched again the next time it is needed, rather than failing every page that needs it until a reload.
- A page the reader left before it finished no longer shows its failure on the page they went to.
