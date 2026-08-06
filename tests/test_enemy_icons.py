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
        # Task 9.6: 1 call for the pageimages query + 1 warm-up GET of the
        # thumbnail itself. Task 9.8: the 2nd lookup is a cache hit that is
        # already warmed, so it must not touch the network again either.
        assert mock_get.call_count == 2, "already-warmed cache hit must not touch the network again"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warmed": True}
        }


def test_stale_pre_98_cache_entry_gets_warmed_on_hit() -> None:
    """Task 9.8 regression: an enemy_icons.json written before Task 9.8 (or
    before Task 9.6 entirely) stores the icon URL as a raw string with no
    `warmed` field. This is exactly the real-world bug report — those
    entries were never warmed and stayed broken forever because the old
    cache-hit branch returned early without ever checking. A cache hit on
    such an entry must now warm it (and only once — a 2nd hit is a no-op)."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        cache_file.write_text(
            json.dumps({"Wilderness Exile": "https://example/icon.png"}), encoding="utf-8"
        )
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=MagicMock()) as mock_get:
            url1 = enemy_icons.get_enemy_icon_url("Wilderness Exile")
            url2 = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url1 == "https://example/icon.png"
        assert url2 == "https://example/icon.png"
        # Only the warm-up GET of the existing URL — never a re-fetch from
        # the pageimages API, the URL was already known.
        assert mock_get.call_count == 1
        assert mock_get.call_args_list[0].args[0] == "https://example/icon.png"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warmed": True}
        }


def test_thumbnail_warm_up_hits_the_icon_url_itself() -> None:
    """Task 9.6: the 2nd request must GET the exact thumbnail URL (not the
    API endpoint again) — this is what forces Fandom's resizer to finish
    generating the thumbnail before a browser ever asks for it."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response("https://example/icon.png")) as mock_get:
            enemy_icons.get_enemy_icon_url("Wilderness Exile")

        calls = mock_get.call_args_list
        assert calls[0].args[0] == enemy_icons.API_BASE
        assert calls[1].args[0] == "https://example/icon.png"


def test_warm_up_failure_does_not_break_lookup() -> None:
    """Task 9.6: warm-up GET failing (2nd requests.get call raises) must not
    stop the icon URL from being returned/cached — best-effort only."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        responses = [_fake_response("https://example/icon.png"), ConnectionError("boom")]

        def _side_effect(*args, **kwargs):
            result = responses.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", side_effect=_side_effect):
            url = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url == "https://example/icon.png"
        # _warm_up_thumbnail() swallows its own ConnectionError internally, so
        # from get_enemy_icon_url's point of view the warm-up call completed
        # (best-effort) and is marked warmed regardless of network outcome —
        # matches the "never crash over a cosmetic icon" spirit of this module.
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warmed": True}
        }


def test_missing_thumbnail_caches_none() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response(None)) as mock_get:
            url = enemy_icons.get_enemy_icon_url("Some Enemy With No Wiki Image")

        assert url is None
        assert mock_get.call_count == 1, "no thumbnail URL -> nothing to warm up, no 2nd call"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Some Enemy With No Wiki Image": {"url": None, "warmed": False}
        }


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
        test_stale_pre_98_cache_entry_gets_warmed_on_hit,
        test_thumbnail_warm_up_hits_the_icon_url_itself,
        test_warm_up_failure_does_not_break_lookup,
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
