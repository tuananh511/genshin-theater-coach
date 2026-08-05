"""
Tests for the API layer — app/api.py (Task 7) + app/main.py (Task 6).

Uses Starlette's TestClient over the FastAPI app (no real server socket). The
domain pipeline is mocked so the tests are offline and do not touch the network
or the real cache file.

Covers:
  Task 6 — GET / returns a non-500 response (404 while index.html is absent).
  Task 7 — GET /api/health returns ok.
         — GET /api/theater returns the serialized warning JSON.
         — TheaterDataError maps to HTTP 422 with a detail message (not 500).
         — ?force_refresh=true is forwarded to the pipeline.

The theater route runs the *real* generate_theater_warnings over a fake ActData,
so serialization of the ActWarning tree is exercised end-to-end.

Run: `python tests/test_api.py`.
"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.main import app as main_app  # noqa: E402
from app.theater_collector import (  # noqa: E402
    ActData, BattleData, BattleVariant, EnemyEntry, EnemyWave, TheaterDataError,
)
from app.enemy_data import ENEMY_DATA  # noqa: E402

try:
    from starlette.testclient import TestClient  # noqa: E402
except ImportError as exc:  # pragma: no cover
    print(f"ERROR: starlette TestClient unavailable: {exc}\n(pip install httpx)")
    raise SystemExit(2)


PERIOD = "Imaginarium Theater/Seasons/2026-08-01"
KNOWN_ENEMY = "Rock Shieldwall Mitachurl"
UNKNOWN_ENEMY = "Totally Made Up Enemy Name 999"

assert KNOWN_ENEMY in ENEMY_DATA, f"test fixture enemy missing from ENEMY_DATA: {KNOWN_ENEMY}"
KNOWN_USE = ENEMY_DATA[KNOWN_ENEMY].get("use", [])


def _fake_act() -> ActData:
    known = EnemyEntry(name=KNOWN_ENEMY, count=3, aura="Pyro", is_bounty_target=False)
    unknown = EnemyEntry(name=UNKNOWN_ENEMY, count=1, aura=None, is_bounty_target=True)
    variant = BattleVariant(
        target="Defeat all opponents",
        level_raw="Lv. 90",
        advantage="Hydro",
        enemies=EnemyWave(waves=[[known, unknown]]),
    )
    battle = BattleData(battle_name="Normal", stage_effects=["Melee Only"], variants=[variant])
    return ActData(act_name="Act 5", description="desc", battles=[battle])


def test_health_returns_ok() -> None:
    with TestClient(main_app) as client:
        resp = client.get("/api/health")
    assert resp.status_code == 200, resp.text
    assert resp.json() == {"status": "ok"}


def test_root_is_not_a_500() -> None:
    # Task 6 criterion was "not a 500 while static/ is empty (pre-Task 8)".
    # Task 8 has since added static/index.html, so the interim 404 no longer
    # applies here — just assert the general "never a bare 500" contract.
    with TestClient(main_app) as client:
        resp = client.get("/")
    assert resp.status_code != 500, f"GET / must not 500: {resp.status_code} {resp.text}"
    assert resp.status_code == 200, f"expected 200 now that static/index.html exists, got {resp.status_code}"


def test_get_theater_serializes_warnings() -> None:
    # icon lookup hits the network (Task 9.5) — patch it out so this test stays offline.
    with patch("app.api.get_theater_data", return_value=(PERIOD, [_fake_act()])), \
         patch("app.api.get_enemy_icon_url", return_value=None):
        with TestClient(main_app) as client:
            resp = client.get("/api/theater")

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["period_title"] == PERIOD

    act = body["acts"][0]
    assert act["act_name"] == "Act 5"
    assert act["description"] == "desc"

    battle = act["battles"][0]
    assert battle["battle_name"] == "Normal"
    assert battle["stage_effects"] == ["Melee Only"]

    variant = battle["variants"][0]
    assert variant["variant_index"] == 1
    assert variant["advantage"] == "Hydro"
    # Task 9.5: target/level_raw go through vi_localize.localize(short=True) —
    # "Defeat all opponents" is a known template phrase and gets translated.
    assert variant["target"] == "Đánh bại tất cả đối thủ"
    assert variant["level_raw"] == "Lv. 90"  # no matching phrase — stays as-is

    wave = variant["waves"][0]
    assert len(wave) == 2, "fixture has 2 enemies in the single wave"

    by_name = {e["enemy_name"]: e for e in wave}
    known = by_name[KNOWN_ENEMY]
    assert known["unknown"] is False, "enemy in ENEMY_DATA must serialize unknown=false"
    assert known["use"] == KNOWN_USE, f"use mismatch: {known['use']!r}"
    assert known["count"] == 3
    assert known["aura"] == "Pyro"
    assert known["is_bounty_target"] is False

    unknown = by_name[UNKNOWN_ENEMY]
    assert unknown["unknown"] is True, "enemy not in ENEMY_DATA must serialize unknown=true"
    assert unknown["use"] == []
    assert unknown["is_bounty_target"] is True


def test_theater_data_error_maps_to_422_not_500() -> None:
    msg = "mùa mới chưa có Battles"
    with patch("app.api.get_theater_data", side_effect=TheaterDataError(msg)):
        with TestClient(main_app) as client:
            resp = client.get("/api/theater")

    assert resp.status_code == 422, f"expected 422, got {resp.status_code} {resp.text}"
    body = resp.json()
    assert msg in body["detail"], f"detail should carry the error message: {body!r}"


def test_force_refresh_is_forwarded() -> None:
    with patch("app.api.get_theater_data", return_value=(PERIOD, [_fake_act()])) as mock_pipe, \
         patch("app.api.get_enemy_icon_url", return_value=None):
        with TestClient(main_app) as client:
            resp = client.get("/api/theater?force_refresh=true")

    assert resp.status_code == 200, resp.text
    mock_pipe.assert_called_once_with(force_refresh=True)


def main() -> None:
    tests = [
        test_health_returns_ok,
        test_root_is_not_a_500,
        test_get_theater_serializes_warnings,
        test_theater_data_error_maps_to_422_not_500,
        test_force_refresh_is_forwarded,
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
