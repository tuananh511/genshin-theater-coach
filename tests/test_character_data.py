"""
Tests for app/character_data.py (Task 9.8 — auto-crawl character roster).

Offline: `requests.get` is mocked, cache file path redirected to a temp file
per-test. Fixture wikitext below is a trimmed, verbatim-shaped copy of the
real `{{Character Infobox|...}}` block fetched from the "Diluc" page during
Task 9.8's probe (see character_data.py module docstring for how it was
verified) — same field names/format, just shortened.

Run: `python tests/test_character_data.py`.
"""
from __future__ import annotations

import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import app.character_data as character_data  # noqa: E402

DILUC_WIKITEXT = """{{Character Card|Diluc (Character Card)}}
{{Character Infobox
|image            = <gallery>
Diluc Card.png|Card
</gallery>
|type             = Playable
|quality          = 5
|weapon           = Claymore
|element          = Pyro
|name             = Diluc
|realname         = Diluc Ragnvindr
|birthday         = April 30th
|biological       = {{Relative Type|Ancestor|Ragnvindr|ref=}}
}}
"""

XIANGLING_WIKITEXT = """{{Character Infobox
|quality          = 4
|weapon           = Polearm
|element          = Pyro
|name             = Xiangling
}}
"""


def _categorymembers_response(titles: list[str]) -> MagicMock:
    resp = MagicMock()
    resp.raise_for_status = MagicMock()
    resp.json.return_value = {
        "query": {"categorymembers": [{"title": t, "ns": 0} for t in titles]}
    }
    return resp


def _revisions_response(wikitext_by_title: dict[str, str]) -> MagicMock:
    resp = MagicMock()
    resp.raise_for_status = MagicMock()
    pages = {
        str(i): {"title": title, "revisions": [{"*": wt}]}
        for i, (title, wt) in enumerate(wikitext_by_title.items())
    }
    resp.json.return_value = {"query": {"pages": pages}}
    return resp


def test_fresh_crawl_populates_and_caches() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get") as mock_get:
            mock_get.side_effect = [
                _categorymembers_response(["Diluc", "Xiangling"]),
                _revisions_response({"Diluc": DILUC_WIKITEXT, "Xiangling": XIANGLING_WIKITEXT}),
            ]
            roster = character_data.get_character_roster()

        assert mock_get.call_count == 2, "1 categorymembers call + 1 batched revisions call"
        assert roster == [
            {"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"},
            {"name": "Xiangling", "quality": 4, "weapon": "Polearm", "element": "Pyro"},
        ]
        saved = json.loads(cache_file.read_text(encoding="utf-8"))
        assert saved["characters"] == roster
        assert "fetched_at" in saved


def test_fresh_cache_hit_skips_network() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        cache_file.write_text(json.dumps({
            "characters": [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}],
            "fetched_at": datetime.now(timezone.utc).isoformat(),
        }), encoding="utf-8")
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get") as mock_get:
            roster = character_data.get_character_roster()

        assert mock_get.call_count == 0, "fresh cache must not touch the network"
        assert roster[0]["name"] == "Diluc"


def test_stale_cache_triggers_refresh() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        old_ts = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        cache_file.write_text(json.dumps({
            "characters": [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}],
            "fetched_at": old_ts,
        }), encoding="utf-8")
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get") as mock_get:
            mock_get.side_effect = [
                _categorymembers_response(["Xiangling"]),
                _revisions_response({"Xiangling": XIANGLING_WIKITEXT}),
            ]
            roster = character_data.get_character_roster()

        assert mock_get.call_count == 2, "stale (>7 days) cache must trigger a fresh crawl"
        assert roster == [{"name": "Xiangling", "quality": 4, "weapon": "Polearm", "element": "Pyro"}]


def test_network_error_falls_back_to_stale_cache() -> None:
    """Best-effort: wiki down / connection error must not wipe out an
    already-known roster — an old DB is still better than an empty one."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        old_ts = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        cache_file.write_text(json.dumps({
            "characters": [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}],
            "fetched_at": old_ts,
        }), encoding="utf-8")
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get", side_effect=requests.exceptions.ConnectionError("offline")):
            roster = character_data.get_character_roster()

        assert roster == [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}]


def test_page_without_infobox_is_skipped() -> None:
    """A category member that isn't actually a real playable-character page
    (or has a malformed/missing Infobox) must be dropped, not crash the
    whole roster — same best-effort spirit as enemy_icons.py."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get") as mock_get:
            mock_get.side_effect = [
                _categorymembers_response(["Diluc", "Some Stray Page"]),
                _revisions_response({"Diluc": DILUC_WIKITEXT, "Some Stray Page": "Not a character page at all."}),
            ]
            roster = character_data.get_character_roster()

        assert roster == [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}]


def test_empty_crawl_result_keeps_old_cache() -> None:
    """If parsing suddenly yields 0 characters (e.g. wiki changed the
    Infobox format), that's more likely a parser bug than "the wiki really
    has 0 playable characters now" — keep serving the old cache instead of
    wiping the DB down to nothing."""
    with tempfile.TemporaryDirectory() as tmp:
        cache_file = Path(tmp) / "character_data.json"
        old_ts = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        cache_file.write_text(json.dumps({
            "characters": [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}],
            "fetched_at": old_ts,
        }), encoding="utf-8")
        with patch.object(character_data, "CACHE_FILE", cache_file), \
             patch("app.character_data.requests.get") as mock_get:
            mock_get.side_effect = [
                _categorymembers_response(["Weird Page"]),
                _revisions_response({"Weird Page": "no infobox here"}),
            ]
            roster = character_data.get_character_roster()

        assert roster == [{"name": "Diluc", "quality": 5, "weapon": "Claymore", "element": "Pyro"}]


if __name__ == "__main__":
    tests = [
        test_fresh_crawl_populates_and_caches,
        test_fresh_cache_hit_skips_network,
        test_stale_cache_triggers_refresh,
        test_network_error_falls_back_to_stale_cache,
        test_page_without_infobox_is_skipped,
        test_empty_crawl_result_keeps_old_cache,
    ]
    passed = 0
    for t in tests:
        try:
            t()
            print(f"PASS  {t.__name__}")
            passed += 1
        except AssertionError as e:
            print(f"FAIL  {t.__name__}: {e}")
        except Exception as e:  # noqa: BLE001
            print(f"ERROR {t.__name__}: {e!r}")
    print(f"\n{passed}/{len(tests)} passed")
    sys.exit(0 if passed == len(tests) else 1)
