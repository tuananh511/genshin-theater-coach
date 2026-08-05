"""
Tests for app/enemy_icons.py (Task 9.5 — icon lookup, cached forever).

Offline: `requests.get` is mocked, and the cache file path is redirected to a
temp file per-test so this never touches the real cache/theater/ directory
or the network.

Run: `python tests/test_enemy_icons.py`.
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import app.enemy_icons as enemy_icons  # noqa: E402


def _fake_response(thumb_url: str | None) -> MagicMock:
    resp = MagicMock()
    resp.raise_for_status = MagicMock()
    page = {"pageid": 1, "title": "Wilderness Exile"}
    if thumb_url:
        page["thumbnail"] = {"source": thumb_url}
    resp.json.return_value = {"query": {"pages": {"1": page}}}
    return resp


def test_fetch_and_cache_hit() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response("https://example/icon.png")) as mock_get:
            url1 = enemy_icons.get_enemy_icon_url("Wilderness Exile")
            url2 = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url1 == "https://example/icon.png"
        assert url2 == "https://example/icon.png"
        mock_get.assert_called_once(), "second call must be served from cache, no 2nd network hit"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {"Wilderness Exile": "https://example/icon.png"}


def test_missing_thumbnail_caches_none() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response(None)):
            url = enemy_icons.get_enemy_icon_url("Some Enemy With No Wiki Image")

        assert url is None
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {"Some Enemy With No Wiki Image": None}


def test_network_error_returns_none_not_raise() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", side_effect=ConnectionError("boom")):
            url = enemy_icons.get_enemy_icon_url("Any Enemy")
        assert url is None


def main() -> None:
    tests = [
        test_fetch_and_cache_hit,
        test_missing_thumbnail_caches_none,
        test_network_error_returns_none_not_raise,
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
