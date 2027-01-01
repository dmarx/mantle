### Fixed

- The local server (`scripts/serve.mjs`) gives images, stylesheets and markdown the content types GitHub Pages gives them. An SVG image used to be served untyped, so a front page with an SVG showed nothing locally while it worked on Pages.
