"""
Offline tests for app/theater_pipeline.py.

Mocks the network collector (no real HTTP) and redirects the cache file to a
temp dir so the real `cache/theater/theater_cache.json` is never touched.

Covers the Task 4 acceptance criteria:
  - force_refresh=True  → calls collector once, writes cache, returns data.
  - force_refresh=False → reads from cache, does NOT call collector again.
  - serialize/deserialize round-trip preserves the ActData structure.
  - TheaterDataError from the collector propagates (no silent fallback).

Run: `python tests/test_theater_pipeline.py`.
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# theater_pipeline.py (copied verbatim from the legacy repo) prints Vietnamese
# status lines ("Dùng cache", "Fetch mới..."). Windows console defaults to
# cp1252 which can't encode those chars and would crash the test runner on the
# print() call — force UTF-8 stdout so the copied code needn't be rewritten.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

import app.theater_pipeline as pipeline  # noqa: E402
import app.theater_cache as theater_cache  # noqa: E402
from app.theater_collector import (  # noqa: E402
    ActData, BattleData, BattleVariant, EnemyEntry, EnemyWave, TheaterDataError,
)


def _fake_act() -> ActData:
    """One Act → one Battle → one Variant → one wave → one enemy."""
    entry = EnemyEntry(name="Test Enemy", count=3, aura="Pyro", is_bounty_target=False)
    variant = BattleVariant(
        target="Defeat all opponents",
        level_raw="Lv. 70",
        advantage="Hydro",
        enemies=EnemyWave(waves=[[entry]]),
    )
    battle = BattleData(battle_name="Normal", stage_effects=["Effect A"], variants=[variant])
    return ActData(act_name="Act 1", description="desc", battles=[battle])


class _TmpCache:
    """Redirect CACHE_FILE to a temp file, restore on exit (even on failure)."""

    def __init__(self) -> None:
        self._orig = theater_cache.CACHE_FILE
        self._tmp = Path(tempfile.mkdtemp()) / "nested" / "theater_cache.json"

    def __enter__(self) -> Path:
        theater_cache.CACHE_FILE = self._tmp
        return self._tmp

    def __exit__(self, *exc) -> None:
        theater_cache.CACHE_FILE = self._orig


PERIOD = "Imaginarium Theater/Seasons/2026-08-01"


def test_force_refresh_fetches_and_writes_cache() -> None:
    fake = [_fake_act()]
    with _TmpCache() as tmp, patch(
        "app.theater_pipeline.get_current_period_title", return_value=PERIOD
    ), patch(
        "app.theater_pipeline.get_current_theater_data", return_value=(PERIOD, fake)
    ) as mock_collector:
        assert not tmp.exists()

        period, acts = pipeline.get_theater_data(force_refresh=True)

        assert period == PERIOD
        assert len(acts) == 1
        assert acts[0].act_name == "Act 1"
        assert mock_collector.call_count == 1, "force_refresh=True must call the collector"
        assert tmp.exists(), "force_refresh must write the cache file"


def test_second_call_reads_from_cache_no_collector() -> None:
    fake = [_fake_act()]
    with _TmpCache(), patch(
        "app.theater_pipeline.get_current_period_title", return_value=PERIOD
    ), patch(
        "app.theater_pipeline.get_current_theater_data", return_value=(PERIOD, fake)
    ) as mock_collector:
        # First call: populates cache.
        pipeline.get_theater_data(force_refresh=True)
        mock_collector.reset_mock()

        # Second call: force_refresh=False → must hit cache, skip collector.
        period, acts = pipeline.get_theater_data(force_refresh=False)

        assert mock_collector.call_count == 0, "cache hit must not call the collector"
        assert period == PERIOD
        # Round-trip: data came back from JSON, must equal original structure.
        assert acts[0].battles[0].variants[0].enemies.waves[0][0].name == "Test Enemy"
        assert acts[0].battles[0].variants[0].advantage == "Hydro"


def test_no_force_refresh_reuses_existing_cache() -> None:
    # If cache already holds this period, even the very first call must NOT
    # hit the collector.
    fake = [_fake_act()]
    with _TmpCache(), patch(
        "app.theater_pipeline.get_current_period_title", return_value=PERIOD
    ), patch(
        "app.theater_pipeline.get_current_theater_data", return_value=(PERIOD, fake)
    ) as mock_collector:
        pipeline.get_theater_data(force_refresh=True)  # populate
        mock_collector.reset_mock()

        pipeline.get_theater_data(force_refresh=False)
        assert mock_collector.call_count == 0


def test_collector_error_propagates() -> None:
    with _TmpCache(), patch(
        "app.theater_pipeline.get_current_period_title", return_value=PERIOD
    ), patch(
        "app.theater_pipeline.get_current_theater_data",
        side_effect=TheaterDataError("mùa mới chưa có Battles"),
    ):
        raised = False
        try:
            pipeline.get_theater_data(force_refresh=True)
        except TheaterDataError:
            raised = True
        assert raised, "TheaterDataError must propagate, not be swallowed"


def main() -> None:
    tests = [
        test_force_refresh_fetches_and_writes_cache,
        test_second_call_reads_from_cache_no_collector,
        test_no_force_refresh_reuses_existing_cache,
        test_collector_error_propagates,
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
