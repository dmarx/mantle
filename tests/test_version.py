# tests/test_version.py
"""Which mantle built a site (mantle/version.py), from a checkout and from an archive, as an action is."""
import io
import shutil
import subprocess
import tarfile
from pathlib import Path

from mantle.version import ROOT, commit


def _git(root: Path, *args: str) -> bytes:
    who = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"]
    return subprocess.run(["git", "-C", str(root), *who, *args], capture_output=True, check=True).stdout


def test_the_commit_is_read_from_a_checkout_and_from_its_archive(tmp_path: Path) -> None:
    root = tmp_path / "repo"
    (root / "mantle").mkdir(parents=True)
    for name in (".gitattributes", "mantle/ARCHIVED"):
        shutil.copy(ROOT / name, root / name)
    assert commit(root) == ""  # neither: the placeholder is no commit
    _git(root, "init", "-q")
    _git(root, "add", "-A")
    _git(root, "commit", "-qm", "x")
    head = _git(root, "rev-parse", "HEAD").decode().strip()
    assert commit(root) == head
    # Unpacked inside another checkout, as an action's folder may be: the archive's commit, not that one's.
    out = root / "unpacked"
    tarfile.open(fileobj=io.BytesIO(_git(root, "archive", "HEAD"))).extractall(out, filter="data")
    assert commit(out) == head
    (out / "mantle/ARCHIVED").unlink()
    assert commit(out) == ""
