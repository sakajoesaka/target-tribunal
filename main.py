"""Vercel entrypoint for the Python backend service (see vercel.json)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "src"))

from target_tribunal.server import app  # noqa: E402

__all__ = ["app"]
