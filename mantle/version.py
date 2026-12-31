# mantle/version.py
"""Which mantle this is: the commit it was checked out or archived at.

A site's build stamp names it (make_data.build_stamp), so that a record that
runs mantle's `main` can tell when the site it published is behind. GitHub
gives a workflow an action as an archive, with no git in it, so the commit is
read from `ARCHIVED`, which git fills in as it makes one (.gitattributes).
"""
from __future__ import annotations

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def commit(root: Path = ROOT) -> str:
    """The commit of the mantle at `root`, or "" when neither git nor an archive says."""
    if (root / ".git").exists():  # its own checkout, not one it happens to be inside
        run = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True)
        return run.stdout.strip() if run.returncode == 0 else ""
    archived = root / "mantle" / "ARCHIVED"
    said = archived.read_text(encoding="utf-8").strip() if archived.is_file() else ""
    return said if re.fullmatch(r"[0-9a-f]{40,64}", said) else ""
