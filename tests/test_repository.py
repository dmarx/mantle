# tests/test_repository.py
"""views.yaml `repository`: where the record's files are kept, read from the checkout or named, refused by name."""
import subprocess

import pytest

from mantle.repository import resolve_repository

GITHUB = {"url": "https://github.com/o/r", "label": "GitHub", "source": "https://github.com/o/r/blob/HEAD/"}


@pytest.mark.parametrize("remote, found", [
    ("https://github.com/o/r", GITHUB), ("https://github.com/o/r.git", GITHUB), ("git@github.com:o/r.git", GITHUB),
    ("https://x-access-token:secret@github.com/o/r.git", GITHUB),  # a token in the remote is never published
    ("ssh://git@github.com/o/r.git", GITHUB),
    ("https://example.com/o/r.git", None), ("https://github.com.example.com/o/r", None), ("/srv/git/r.git", None),
])
def test_without_the_key_it_is_the_checkout_s_origin_on_github(tmp_path, remote, found) -> None:
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    subprocess.run(["git", "-C", str(tmp_path), "remote", "add", "origin", remote], check=True)
    assert resolve_repository({}, tmp_path) == found
    assert resolve_repository({"repository": False}, tmp_path) is None


def test_no_checkout_and_no_key_is_no_links(tmp_path) -> None:
    assert resolve_repository({}, tmp_path) is None
    assert resolve_repository({}, "") is None


def test_it_can_be_named_and_said_to_show_files_elsewhere() -> None:
    assert resolve_repository({"repository": "https://github.com/o/r/"}, None) == GITHUB
    assert resolve_repository({"repository": {"url": "https://git.example.com/o/r", "source": "https://git.example.com/o/r/src/branch/dev/"}}, None) == {
        "url": "https://git.example.com/o/r", "label": "Repository", "source": "https://git.example.com/o/r/src/branch/dev/"}


@pytest.mark.parametrize("given, message", [
    ("github.com/o/r", "repository.url is an http"), (True, "repository is its URL"), ({"label": "x"}, "repository.url"),
    ({"url": "https://github.com/o/r", "ref": "dev"}, "`ref` is not a key"),
    ({"url": "https://github.com/o/r", "source": "https://github.com/o/r/blob/dev"}, "ends in `/`"),
    ("javascript:alert(1)//x", "repository.url is an http"),
])
def test_refused_by_name(given, message) -> None:
    with pytest.raises(ValueError, match=message):
        resolve_repository({"repository": given}, None)
