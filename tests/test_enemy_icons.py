"""
Tests for app/enemy_icons.py (Task 9.5 — icon lookup, cached forever;
Task 9.6/9.8/9.9 — warm-up race-condition fixes, see module docstring).

Offline: `requests.get` is mocked, `time.sleep` is mocked (no real waiting),
and the cache file path is redirected to a temp file per-test so this never
touches the real cache/theater/ directory or the network.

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

# Task 9.9's warm-up now does 1 + _WARMUP_EXTRA_ATTEMPTS GETs of the
# thumbnail URL itself (instead of 1) — read the real constant so these
# tests keep passing if that number is ever tuned again.
_WARMUP_GET_COUNT = 1 + enemy_icons._WARMUP_EXTRA_ATTEMPTS


def _fake_response(thumb_url: str | None) -> MagicMock:
    resp = MagicMock()
    resp.raise_for_status = MagicMock()
    page = {"pageid": 1, "title": "Wilderness Exile"}
    if thumb_url:
        page["thumbnail"] = {"source": thumb_url}
    resp.json.return_value = {"query": {"pages": {"1": page}}}
    return resp


def _no_sleep():
    """Context manager patching time.sleep to a no-op so warm-up retries
    don't actually block the test suite for real seconds."""
    return patch("app.enemy_icons.time.sleep")


def test_fetch_and_cache_hit() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response("https://example/icon.png")) as mock_get, \
             _no_sleep():
            url1 = enemy_icons.get_enemy_icon_url("Wilderness Exile")
            url2 = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url1 == "https://example/icon.png"
        assert url2 == "https://example/icon.png"
        # Task 9.6/9.9: 1 call for the pageimages query + N warm-up GETs of
        # the thumbnail itself. Task 9.8: the 2nd lookup is a cache hit that
        # is already warmed at the current WARM_VERSION, so it must not
        # touch the network again either.
        assert mock_get.call_count == 1 + _WARMUP_GET_COUNT, \
            "already-warmed (current WARM_VERSION) cache hit must not touch the network again"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warm_version": enemy_icons.WARM_VERSION}
        }


def test_stale_pre_98_cache_entry_gets_warmed_on_hit() -> None:
    """Task 9.8 regression: an enemy_icons.json written before Task 9.8 (or
    before Task 9.6 entirely) stores the icon URL as a raw string with no
    `warmed`/`warm_version` field. This is exactly the real-world bug report
    — those entries were never warmed and stayed broken forever because the
    old cache-hit branch returned early without ever checking. A cache hit
    on such an entry must now (re-)warm it at the current WARM_VERSION (and
    only once — a 2nd hit is a no-op)."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        cache_file.write_text(
            json.dumps({"Wilderness Exile": "https://example/icon.png"}), encoding="utf-8"
        )
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=MagicMock()) as mock_get, \
             _no_sleep():
            url1 = enemy_icons.get_enemy_icon_url("Wilderness Exile")
            url2 = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url1 == "https://example/icon.png"
        assert url2 == "https://example/icon.png"
        # Only the warm-up GETs of the existing URL — never a re-fetch from
        # the pageimages API, the URL was already known.
        assert mock_get.call_count == _WARMUP_GET_COUNT
        for call in mock_get.call_args_list:
            assert call.args[0] == "https://example/icon.png"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warm_version": enemy_icons.WARM_VERSION}
        }


def test_task_98_warmed_entry_still_gets_rewarmed_task_99() -> None:
    """Task 9.9 regression — this is the actual real-world bug report: an
    entry already marked `warmed: true` by the OLD (Task 9.8) single-GET
    logic is exactly the shape sitting in the user's real
    cache/theater/enemy_icons.json today, and it can still be a broken icon
    (see module docstring — a single GET can get back a 200 that isn't the
    finished thumbnail). A cache hit on that old shape must re-warm using
    the current (multi-attempt) logic rather than trusting the old
    `warmed: true` forever."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        cache_file.write_text(
            json.dumps({"Wilderness Exile": {"url": "https://example/icon.png", "warmed": True}}),
            encoding="utf-8",
        )
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=MagicMock()) as mock_get, \
             _no_sleep():
            url1 = enemy_icons.get_enemy_icon_url("Wilderness Exile")
            url2 = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url1 == "https://example/icon.png"
        assert url2 == "https://example/icon.png"
        # 1st call upgrades+rewarms (current logic, N GETs); 2nd call is a
        # true no-op at the current WARM_VERSION.
        assert mock_get.call_count == _WARMUP_GET_COUNT
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warm_version": enemy_icons.WARM_VERSION}
        }


def test_thumbnail_warm_up_retries_the_icon_url_itself_with_delay() -> None:
    """Task 9.6/9.9: every warm-up request must GET the exact thumbnail URL
    (not the API endpoint again), spaced out with a real sleep between
    attempts — this is what gives Fandom's resizer wall-clock time to finish
    generating the thumbnail before a browser ever asks for it."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response("https://example/icon.png")) as mock_get, \
             patch("app.enemy_icons.time.sleep") as mock_sleep:
            enemy_icons.get_enemy_icon_url("Wilderness Exile")

        calls = mock_get.call_args_list
        assert calls[0].args[0] == enemy_icons.API_BASE
        for warmup_call in calls[1:]:
            assert warmup_call.args[0] == "https://example/icon.png"
        assert len(calls) == 1 + _WARMUP_GET_COUNT
        # Sleep happens between attempts, not after the last one.
        assert mock_sleep.call_count == _WARMUP_GET_COUNT - 1
        for sleep_call in mock_sleep.call_args_list:
            assert sleep_call.args[0] == enemy_icons._WARMUP_RETRY_DELAY_SECONDS


def test_warm_up_failure_does_not_break_lookup() -> None:
    """Task 9.6: a warm-up GET failing (any of the retry GETs raises) must
    not stop the icon URL from being returned/cached — best-effort only."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        responses = [_fake_response("https://example/icon.png")] + \
            [ConnectionError("boom")] * _WARMUP_GET_COUNT

        def _side_effect(*args, **kwargs):
            result = responses.pop(0)
            if isinstance(result, Exception):
                raise result
            return result

        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", side_effect=_side_effect), \
             _no_sleep():
            url = enemy_icons.get_enemy_icon_url("Wilderness Exile")

        assert url == "https://example/icon.png"
        # Every warm-up attempt swallows its own ConnectionError internally,
        # so from get_enemy_icon_url's point of view the warm-up sequence
        # completed (best-effort) and is marked at the current WARM_VERSION
        # regardless of network outcome — matches the "never crash over a
        # cosmetic icon" spirit of this module.
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Wilderness Exile": {"url": "https://example/icon.png", "warm_version": enemy_icons.WARM_VERSION}
        }


def test_missing_thumbnail_caches_none() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", return_value=_fake_response(None)) as mock_get, \
             _no_sleep():
            url = enemy_icons.get_enemy_icon_url("Some Enemy With No Wiki Image")

        assert url is None
        assert mock_get.call_count == 1, "no thumbnail URL -> nothing to warm up, no 2nd call"
        assert json.loads(cache_file.read_text(encoding="utf-8")) == {
            "Some Enemy With No Wiki Image": {"url": None, "warm_version": 0}
        }


def test_network_error_returns_none_not_raise() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "enemy_icons.json"
        with patch.object(enemy_icons, "ICON_CACHE_FILE", cache_file), \
             patch("app.enemy_icons.requests.get", side_effect=ConnectionError("boom")), \
             _no_sleep():
            url = enemy_icons.get_enemy_icon_url("Any Enemy")
        assert url is None


def main() -> None:
    tests = [
        test_fetch_and_cache_hit,
        test_stale_pre_98_cache_entry_gets_warmed_on_hit,
        test_task_98_warmed_entry_still_gets_rewarmed_task_99,
        test_thumbnail_warm_up_retries_the_icon_url_itself_with_delay,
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
