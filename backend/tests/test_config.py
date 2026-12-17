import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def test_the_test_settings_ignore_the_developers_environment():
    """A .env made for local development (dev outbox on, rate limits off) must not change tests."""
    env = {
        **os.environ,
        "BEHIND_PROXY": "1",
        "DEV_OUTBOX": "1",
        "FRONTEND_URL": "https://example.com",
        "RATELIMIT_ENABLED": "0",
        "RATELIMIT_STORAGE_URI": "redis://elsewhere",
    }
    code = (
        "from app.config import TestConfig as C;"
        "print(C.BEHIND_PROXY, C.DEV_OUTBOX, C.FRONTEND_URL);"
        "print(C.RATELIMIT_ENABLED, C.RATELIMIT_STORAGE_URI)"
    )

    result = subprocess.run(
        [sys.executable, "-c", code],
        env=env,
        cwd=BACKEND,
        capture_output=True,
        text=True,
        check=True,
    )

    assert result.stdout.split() == ["False", "False", "http://localhost:5173", "True", "memory://"]
