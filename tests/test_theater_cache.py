"""
Offline tests for app/theater_cache.py — round-trip put/get, cache miss
returns None, and _save() creates the cache/theater/ dir on first write.

No network. CACHE_FILE is redirected to a temp dir per test so the real
`cache/theater/theater_cache.json` is never touched. Run:
`python tests/test_theater_cache.py`.
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path

# Make the project root importable when run as `python tests/test_theater_cache.py`
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app.theater_cache as theater_cache  # noqa: E402


class _TmpCache:
    """Redirect CACHE_FILE to a temp file, restore on exit (even on failure)."""

    def __init__(self) -> None:
        self._orig = theater_cache.CACHE_FILE
        # Use a nested subdir under the temp dir so the cache file's parent
        # does not exist yet — mirrors the real `cache/theater/` path which
        # is two levels deep and may not exist on first run. mkdtemp() only
        # creates the top temp dir, so `nested/theater_cache.json`'s parent
        # is absent until _ensure_dir() runs.
        self._tmp = Path(tempfile.mkdtemp()) / "nested" / "theater_cache.json"

    def __enter__(self) -> Path:
        theater_cache.CACHE_FILE = self._tmp
        return self._tmp

    def __exit__(self, *exc) -> None:
        theater_cache.CACHE_FILE = self._orig


def test_put_then_get_roundtrip() -> None:
    with _TmpCache() as tmp:
        assert not tmp.exists(), "tmp cache file must not exist before first put"
        theater_cache.put("test-period", {"acts": [], "note": "round-trip"})
        assert tmp.exists(), "put() must create the cache file"

        result = theater_cache.get("test-period")
        assert result == {"acts": [], "note": "round-trip"}, f"round-trip mismatch: {result!r}"


def test_put_overwrites_previous_period() -> None:
    # put() always wipes other keys (mirrors Abyss cache behaviour) — only the
    # latest period_title survives, so a previous period must read as miss.
    with _TmpCache():
        theater_cache.put("2026-07-01", {"acts": [{"act_name": "old"}]})
        theater_cache.put("2026-08-01", {"acts": [{"act_name": "new"}]})

        assert theater_cache.get("2026-08-01") == {"acts": [{"act_name": "new"}]}
        assert theater_cache.get("2026-07-01") is None, "old period must be wiped on new put()"


def test_get_missing_returns_none_not_raise() -> None:
    with _TmpCache():
        assert theater_cache.get("khong-ton-tai") is None


def test_save_creates_nested_cache_dir() -> None:
    # _save() must mkdir parents when the cache/ dir does not exist yet.
    with _TmpCache() as tmp:
        assert not tmp.parent.exists(), "precondition: cache dir not yet created"
        theater_cache.put("p", {"acts": []})
        assert tmp.parent.exists(), "put() must create the cache/theater/ directory"


def main() -> None:
    tests = [
        test_put_then_get_roundtrip,
        test_put_overwrites_previous_period,
        test_get_missing_returns_none_not_raise,
        test_save_creates_nested_cache_dir,
    ]
    failed = 0
    for t in tests:
        try:
            t()
            print(f"PASS  {t.__name__}")
        except AssertionError as e:
            failed += 1
            print(f"FAIL  {t.__name__}: {e}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"ERROR {t.__name__}: {type(e).__name__}: {e}")
    print(f"\n{len(tests) - failed}/{len(tests)} passed")
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
