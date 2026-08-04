"""
Offline tests for app/theater_planner.py — generate_theater_warnings().

Builds a fake ActData (1 act → 1 battle → 1 variant → 1 wave → 2 enemies):
one enemy that exists in ENEMY_DATA, one that does not. Verifies the Task 5
criteria: known enemy → unknown=False with correct use/avoid, unknown enemy
→ unknown=True.

No network. Run: `python tests/test_theater_planner.py`.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

# format_warnings() prints Vietnamese text ("chưa có dữ liệu...", "dùng ...")
# which the Windows cp1252 console can't encode — force UTF-8 stdout.
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.enemy_data import ENEMY_DATA  # noqa: E402
from app.theater_collector import (  # noqa: E402
    ActData, BattleData, BattleVariant, EnemyEntry, EnemyWave,
)
from app.theater_planner import (  # noqa: E402
    generate_theater_warnings, format_warnings,
)


# Pick a real enemy guaranteed in ENEMY_DATA, capturing its use/avoid dicts.
KNOWN_ENEMY = "Rock Shieldwall Mitachurl"
assert KNOWN_ENEMY in ENEMY_DATA, f"test fixture enemy missing from ENEMY_DATA: {KNOWN_ENEMY}"
KNOWN_USE = ENEMY_DATA[KNOWN_ENEMY].get("use", [])
KNOWN_AVOID = ENEMY_DATA[KNOWN_ENEMY].get("avoid", [])

UNKNOWN_ENEMY = "Totally Made Up Enemy Name 999"


def _fake_act() -> ActData:
    known = EnemyEntry(name=KNOWN_ENEMY, count=2, aura="Pyro", is_bounty_target=False)
    unknown = EnemyEntry(name=UNKNOWN_ENEMY, count=1, aura=None, is_bounty_target=True)
    variant = BattleVariant(
        target="Defeat all opponents",
        level_raw="Lv. 90",
        advantage="Hydro",
        enemies=EnemyWave(waves=[[known, unknown]]),
    )
    battle = BattleData(battle_name="Normal", stage_effects=[], variants=[variant])
    return ActData(act_name="Act 5", description="test desc", battles=[battle])


def test_known_enemy_not_unknown_and_has_use_avoid() -> None:
    acts = [_fake_act()]
    warnings = generate_theater_warnings(acts)

    wave = warnings[0].battles[0].variants[0].waves[0]
    warn_by_name = {ew.enemy_name: ew for ew in wave}

    known = warn_by_name[KNOWN_ENEMY]
    assert known.unknown is False, "enemy in ENEMY_DATA must be unknown=False"
    assert known.use == KNOWN_USE, f"use mismatch: {known.use!r}"
    assert known.avoid == KNOWN_AVOID, f"avoid mismatch: {known.avoid!r}"
    # Fields from the EnemyEntry must be carried through unchanged.
    assert known.count == 2
    assert known.aura == "Pyro"
    assert known.is_bounty_target is False


def test_unknown_enemy_flag() -> None:
    acts = [_fake_act()]
    warnings = generate_theater_warnings(acts)

    wave = warnings[0].battles[0].variants[0].waves[0]
    warn_by_name = {ew.enemy_name: ew for ew in wave}

    unknown = warn_by_name[UNKNOWN_ENEMY]
    assert unknown.unknown is True, "enemy not in ENEMY_DATA must be unknown=True"
    assert unknown.use == [], "unknown enemy must have empty use"
    assert unknown.avoid == [], "unknown enemy must have empty avoid"
    # Entry fields still carried through (bounty flag is info, not a warning).
    assert unknown.is_bounty_target is True
    assert unknown.count == 1


def test_variant_advantage_and_target_carried_through() -> None:
    acts = [_fake_act()]
    warnings = generate_theater_warnings(acts)

    variant = warnings[0].battles[0].variants[0]
    assert variant.advantage == "Hydro"
    assert variant.target == "Defeat all opponents"
    assert variant.level_raw == "Lv. 90"
    assert variant.variant_index == 1, "variant_index must be 1-based"


def test_format_warnings_runs_without_error() -> None:
    # format_warnings() renders Vietnamese text with non-ASCII chars — must
    # not raise (UTF-8 stdout already forced above).
    acts = [_fake_act()]
    warnings = generate_theater_warnings(acts)
    out = format_warnings(warnings)
    assert KNOWN_ENEMY in out
    assert UNKNOWN_ENEMY in out, "unknown enemy should still be listed"


def main() -> None:
    tests = [
        test_known_enemy_not_unknown_and_has_use_avoid,
        test_unknown_enemy_flag,
        test_variant_advantage_and_target_carried_through,
        test_format_warnings_runs_without_error,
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
