# mantle/repository.py
"""views.yaml's `repository`: where the record's files are kept, for the bar's
link to it and each page's link to its own source (ADR-031).

    repository: https://github.com/OWNER/REPO     # or, to say more:
    repository:
      url: https://github.com/OWNER/REPO
      label: GitHub                               # what the links call it
      source: https://github.com/OWNER/REPO/blob/HEAD/   # where it shows a file; HEAD is its default branch
    repository: false                             # no links

Without the key it is read from the checkout's `origin`, when that is on
GitHub: only OWNER/REPO is taken from it, since a remote's URL can hold a
token. Anywhere else has to be named, and is refused by name if it is no
URL (DP-007).
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

KEYS = {"url", "label", "source"}
ORIGIN = re.compile(r"^(?:(?:https?|ssh|git)://(?:[^/@]*@)?github\.com/|(?:[^/@:]+@)?github\.com:)([\w.-]+)/([\w.-]+?)(?:\.git)?/?$")


def _origin(root: str | Path | None) -> str | None:
    if not root:
        return None
    try:
        out = subprocess.run(["git", "-C", str(root), "remote", "get-url", "origin"], capture_output=True, text=True, check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return None
    found = ORIGIN.match(out)
    return f"https://github.com/{found[1]}/{found[2]}" if found else None


def _url(where: str, value) -> str:
    if not (isinstance(value, str) and re.match(r"^https?://[^/\s@]+/\S+$", value)):
        raise ValueError(f"{where} is an http(s) URL, as https://github.com/OWNER/REPO, not {value!r}")
    return value


def resolve_repository(spec: dict, root: str | Path | None) -> dict | None:
    """The manifest's `repository`, `{url, label, source}`, or None for no links."""
    given = spec.get("repository")
    if given is False:
        return None
    if given is None:
        if not (url := _origin(root)):
            return None
        given = {"url": url}
    if isinstance(given, str):
        given = {"url": given}
    if not isinstance(given, dict):
        raise ValueError("repository is its URL, a mapping with one, or false for no links")
    if stray := sorted(set(given) - KEYS):
        raise ValueError(f"repository: `{stray[0]}` is not a key of it; the keys are {', '.join(sorted(KEYS))}")
    url = _url("repository.url", given.get("url")).rstrip("/")
    source = _url("repository.source", given.get("source") or f"{url}/blob/HEAD/")
    if not source.endswith("/"):
        raise ValueError(f"repository.source is where a file's path is added, so it ends in `/`: {source!r}")
    label = str(given.get("label") or ("GitHub" if url.split("/")[2] == "github.com" else "Repository"))
    return {"url": url, "label": label, "source": source}
