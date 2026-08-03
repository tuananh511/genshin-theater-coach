"""
Offline tests for app/theater_collector.py — exercise parse_wikitext() (the
riskiest logic: nested {{Color}} stripping, depth-aware pipe split, battle
headers, N variants, aura suffix, bounty/danger suffix, *- count, multi-wave
//, multi-enemy ;, {{Description}} with nested pipes, Arcana implicit battle).

No network access required — all parsing runs against a synthetic wikitext
fixture. Run: `python tests/test_theater_collector.py`.
"""
from __future__ import annotations

import sys
from pathlib import Path

# Make the project root importable when run as `python tests/test_theater_collector.py`
# (the script dir is on sys.path[0], not the repo root) — the project uses a
# namespace `app` package with no __init__.py, so the root must be on the path.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.theater_collector import (
    ActData,
    TheaterDataError,
    get_current_period_title,
    get_current_theater_data,
    parse_wikitext,
)

# Synthetic wikitext mirroring the real genshin-impact.fandom.com season-page
# structure: 2 acts (1 normal battle act, 1 Arcana challenge), nested {{Color}},
# {{Aura}} suffix, bounty `{ text=- $ danger=1 }` suffix, multi-wave enemies.
FIXTURE = """===Act 1===

;Battle{{Colon}}Normal
'''Stage Effects'''

** {{Color|Pyro|Fire damage over time}}

{{Domain Enemies
|target1 = {{Color|help|"Star Challenge"}}
|level1 = Easy Mode: 75<br>Normal Mode: 80
|advantage1 = Pyro
|enemies1 = Thunderhelm Lawachurl*1/{{Aura|Engulfing Storm}}//Hydro Samachurl*2;Anemo Specter*-
|target2 = Defeat target2
|level2 = 80
|advantage2 = Hydro
|enemies2 = Bounty Boss{ text=- $ danger=1 };Whelp*3
}}

===Arcana Challenge I===

{{Description|Mechanism description here|name=Arcana}}
{{Domain Enemies
|level1 = 85
|advantage1 = Electro
|enemies1 = Electro Hypostasis*1
}}
"""


def test_parse_two_acts() -> None:
    acts = parse_wikitext(FIXTURE)
    assert len(acts) == 2, f"expected 2 acts, got {len(acts)}"


def test_act1_structure() -> None:
    (act1, _arcana) = parse_wikitext(FIXTURE)
    assert act1.act_name == "Act 1"
    assert act1.description is None
    assert len(act1.battles) == 1

    battle = act1.battles[0]
    assert battle.battle_name == "Normal"
    assert battle.stage_effects == ["Fire damage over time"]
    assert len(battle.variants) == 2, "expected 2 independent variants"


def test_act1_variant1_nested_color_and_expected_fields() -> None:
    (act1, _arcana) = parse_wikitext(FIXTURE)
    v1 = act1.battles[0].variants[0]
    # {{Color|help|"Star Challenge"}} -> display text "Star Challenge"
    assert v1.target == "Star Challenge"
    assert v1.advantage == "Pyro"
    assert v1.level_raw is not None
    assert "75" in v1.level_raw and "80" in v1.level_raw


def test_act1_variant1_enemies_aura_and_multiwave() -> None:
    (act1, _arcana) = parse_wikitext(FIXTURE)
    waves = act1.battles[0].variants[0].enemies.waves
    assert len(waves) == 2, f"expected 2 waves (split by //), got {len(waves)}"

    # wave 1: single enemy with aura suffix
    assert waves[0][0].name == "Thunderhelm Lawachurl"
    assert waves[0][0].count == 1
    assert waves[0][0].aura == "Engulfing Storm"
    assert waves[0][0].is_bounty_target is False

    # wave 2: two enemies split by ';'
    assert waves[1][0].name == "Hydro Samachurl"
    assert waves[1][0].count == 2
    assert waves[1][1].name == "Anemo Specter"
    assert waves[1][1].count == -1, "'*-' must map to count=-1 (unlimited)"


def test_act1_variant2_bounty_danger_suffix() -> None:
    (act1, _arcana) = parse_wikitext(FIXTURE)
    v2 = act1.battles[0].variants[1]
    assert v2.target == "Defeat target2"
    assert v2.advantage == "Hydro"

    waves = v2.enemies.waves
    assert len(waves) == 1
    # '{ text=- $ danger=1 }' suffix -> count=-1, is_bounty_target=True
    boss = waves[0][0]
    assert boss.name == "Bounty Boss"
    assert boss.count == -1
    assert boss.is_bounty_target is True
    # classic '*N' suffix still parsed in the same field
    assert waves[0][1].name == "Whelp"
    assert waves[0][1].count == 3
    assert waves[0][1].is_bounty_target is False


def test_arcana_implicit_battle_and_description() -> None:
    (_act1, arcana) = parse_wikitext(FIXTURE)
    assert arcana.act_name == "Arcana Challenge I"
    # {{Description|Mechanism...|name=Arcana}} -> text param is parts[1]
    assert arcana.description == "Mechanism description here"
    assert len(arcana.battles) == 1, "Arcana has no ;Battle header -> 1 implicit battle"

    battle = arcana.battles[0]
    assert battle.battle_name is None, "implicit battle has no name"
    assert battle.stage_effects == []
    assert len(battle.variants) == 1

    v = battle.variants[0]
    assert v.target is None, "no target1 field -> target None"
    assert v.level_raw == "85"
    assert v.advantage == "Electro"

    ew = v.enemies.waves
    assert len(ew) == 1
    assert ew[0][0].name == "Electro Hypostasis"
    assert ew[0][0].count == 1
    assert ew[0][0].is_bounty_target is False


def test_module_exposes_public_api() -> None:
    # Smoke test: the entry-point names the API/pipeline layers rely on exist.
    assert callable(get_current_theater_data)
    assert callable(get_current_period_title)
    assert issubclass(TheaterDataError, Exception)
    assert isinstance(ActData.__name__, str)


def main() -> None:
    tests = [
        test_parse_two_acts,
        test_act1_structure,
        test_act1_variant1_nested_color_and_expected_fields,
        test_act1_variant1_enemies_aura_and_multiwave,
        test_act1_variant2_bounty_danger_suffix,
        test_arcana_implicit_battle_and_description,
        test_module_exposes_public_api,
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
