# mantle/docs_part.py
"""views.yaml's `docs`: the documents that are the site's documentation, kept
apart from the record they document.

    docs:
      scheme: DOC                  # the scheme whose documents are the docs
      home: DOC-001                # the docs' front page, and the site's
      source_url: https://github.com/OWNER/REPO/blob/HEAD/   # optional

The site opens on `home` (unless views.yaml has a `home` of its own, home.py), shows a docs page as a page rather than a record
entry (no facts, no relations), and marks which part the reader is in. A
relative link in a docs page that names no document (a source file, a
generated page) is read from the page's source and linked at `source_url`,
where the repository shows it (`repository`, when `source_url` is not given; repository.py); with neither it is shown as text
that says it is not published here, as in any other body. A key, a scheme
or a home this does not know is refused by name (DP-007).
"""
from __future__ import annotations

KEYS = {"scheme", "home", "source_url"}


def resolve_docs(spec: dict, record: dict, paths: dict[str, str]) -> dict | None:
    """The manifest's `docs`, or None. `paths` is each document of the scheme's source file, by code."""
    docs = spec.get("docs")
    if not docs:
        return None
    if extra := sorted(set(docs) - KEYS):
        raise ValueError(f"docs: `{extra[0]}` is not a key of docs; the keys are {', '.join(sorted(KEYS))}")
    scheme = str(docs.get("scheme") or "")
    if scheme not in record["schemes"]:
        raise ValueError(f"docs: scheme `{scheme}` is not one of this record's: {', '.join(record['schemes'])}")
    home = str(docs.get("home") or "")
    if home not in paths:
        raise ValueError(f"docs: home `{home}` is not a document of {scheme}")
    url = str(docs.get("source_url") or "")
    if url and not (url.startswith(("https://", "http://")) and url.endswith("/")):
        raise ValueError(f"docs: source_url {url!r} is not a URL to read a file at: an http(s) URL ending in `/`")
    return {"scheme": scheme, "home": home, "sourceUrl": url, "paths": dict(sorted(paths.items()))}
