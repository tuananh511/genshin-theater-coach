"""
Tests for app/vi_localize.py (Task 9.5 — Vietnamese localization, no AI).

Run: `python tests/test_vi_localize.py`.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.vi_localize import localize  # noqa: E402


def test_localize_none_stays_none() -> None:
    assert localize(None) is None
    assert localize(None, short=True) is None


def test_short_translates_known_mode_labels_keeps_numbers() -> None:
    raw = "Easy Mode: 75<br>Normal Mode: 80<br>Hard/Visionary Mode: 85"
    out = localize(raw, short=True)
    assert "Chế độ Dễ: 75" in out
    assert "Chế độ Thường: 80" in out
    assert "Chế độ Khó/Thị Kiến: 85" in out
    assert "<br>" in out, "must not touch <br> — frontend still needs it"


def test_short_translates_defeat_all_opponents() -> None:
    assert localize("Defeat all opponents", short=True) == "Đánh bại tất cả đối thủ"


def test_short_star_challenge_with_seconds_suffix() -> None:
    raw = "Star Challenge Defeat all opponents within 80s"
    out = localize(raw, short=True)
    assert out == "Thử Thách Sao: Đánh bại tất cả đối thủ trong vòng 80 giây"


def test_short_unknown_text_passes_through_unchanged() -> None:
    raw = "Lv. 90"
    assert localize(raw, short=True) == raw


# --- Task 9.6: numbered templates that Task 9.5's plain substring dict could
# not match (variable number embedded in otherwise-fixed wording). ---

def test_short_defeat_n_opponents() -> None:
    raw = "Star Challenge Defeat 24 opponents"
    assert localize(raw, short=True) == "Thử Thách Sao Đánh bại 24 đối thủ"


def test_short_defeat_as_many_as_possible_with_time_limit() -> None:
    raw = "Defeat as many opponents as possible (at least 20) within the time limit (120s)"
    out = localize(raw, short=True)
    assert out == "Đánh bại càng nhiều đối thủ càng tốt (tối thiểu 20) trong giới hạn thời gian (120 giây)"


def test_short_defeat_bounties_with_time_limit() -> None:
    raw = "Defeat a specific number of Bounties (6) within the time limit (120s)"
    out = localize(raw, short=True)
    assert out == "Đánh bại một số lượng Bounty nhất định (6) trong giới hạn thời gian (120 giây)"


def test_short_arcana_challenge_countdown_target() -> None:
    raw = "Arcana Challenge Keep fighting until the countdown ends (360s)<br>Star Challenge Defeat 18 opponents"
    out = localize(raw, short=True)
    assert out == (
        "Thử Thách Arcana Tiếp tục chiến đấu cho đến khi hết giờ (360 giây)"
        "<br>Thử Thách Sao Đánh bại 18 đối thủ"
    )


def test_short_element_characters_advantage_keeps_element_name() -> None:
    assert localize("Cryo characters have an advantage", short=True) == "Nhân vật Cryo có lợi thế"
    assert localize("Hydro characters have an advantage", short=True) == "Nhân vật Hydro có lợi thế"


def test_short_reaction_advantage_reorders_reaction_name_first() -> None:
    raw = "Electro-Charged reactions have an advantage<br>Lunar-Charged reactions have an advantage"
    out = localize(raw, short=True)
    assert out == "phản ứng Electro-Charged có lợi thế<br>phản ứng Lunar-Charged có lợi thế"


def test_short_aligned_attacks_advantage() -> None:
    raw = "Focus fire on a single enemy<br>Pneuma-aligned attacks have an advantage"
    out = localize(raw, short=True)
    assert out == "Tập trung hoả lực vào 1 kẻ địch<br>Đòn đánh thuộc tính Pneuma có lợi thế"


def test_short_moonsign_levels_advantage() -> None:
    raw = "Moonsign Levels have an advantage"
    assert localize(raw, short=True) == "Cấp Moonsign có lợi thế"


def test_exact_match_translates_hiljetta_armor_description() -> None:
    raw = (
        "In battle, the Nemesis will summon battle armor from three directions. This armor "
        "can enhance the Nemesis. Trigger Frozen on the Nemesis, or use Overloaded on her, "
        "to break her battle armor and prevent the armor from attaching to her. The Nemesis "
        "is enhanced according to the number of armor pieces attached, and should no armor "
        "attach, no enhancement effects will be granted. Additionally, if the battle armor "
        "attaches to the Nemesis and she is in Frozen state, the armor will automatically "
        "apply a Shatter reaction, dealing a large amount of DMG as the frozen armor breaks "
        "and falls to the ground. Battle armor that has fallen to the ground will increase "
        "the ATK of all characters within a certain range."
    )
    out = localize(raw)
    assert out != raw
    assert "Nemesis" in out and "giáp" in out


def test_exact_match_translates_knuckle_duckle_description_with_trailing_ellipsis() -> None:
    """Task 9.6 regression: the real wiki text ends in '...' — the Task 9.5
    dict entry was missing it and silently never matched."""
    raw = (
        "A duck-shaped combat machine built from scrap metal and powered by kuuvahki. "
        "It is programmed with a variety of strategies.<br>After the battle begins, "
        "it will enter Duckstruction Mode, becoming more aggressive, generating a Ward "
        "for itself, and summoning floating Stamping Devices to harass you.<br>When this "
        "happens, you must first deal with the Stamping Devices. Deal DMG with "
        "Electro-Charged or Lunar-Charged reactions, or destroy them directly, to fry "
        "their circuits and cause them to attack Knuckle Duckle's Ward instead..."
    )
    out = localize(raw)
    assert out != raw, "must translate, not fall through to English"
    assert "con vịt" in out


def test_exact_match_translates_stage_effect_keeps_bold_markup() -> None:
    raw = (
        "'''Treacherous Thunder''': A period of time after the challenge begins, thunder "
        "will descend and strike your characters."
    )
    out = localize(raw)
    assert out.startswith("'''"), "bold wiki markup must survive so wikiToHtml still renders <strong>"
    assert "Sấm Sét" in out


def test_exact_match_translates_full_description() -> None:
    raw = (
        "Keep fighting until the countdown ends. End the stage with at least one character "
        "left standing to successfully complete the challenge. Each opponent you defeat "
        "will take time off the countdown.<br>Once the challenge begins, all party members "
        "will continuously lose small amounts of HP."
    )
    out = localize(raw)
    assert out != raw, "known text should come back translated"
    assert "đồng hồ đếm ngược" in out
    assert "<br>" in out


def test_exact_no_match_falls_back_to_english_untouched() -> None:
    raw = "Some brand new Act description not yet added to TEXT_VI."
    assert localize(raw) == raw


def main() -> None:
    tests = [
        test_localize_none_stays_none,
        test_short_translates_known_mode_labels_keeps_numbers,
        test_short_translates_defeat_all_opponents,
        test_short_star_challenge_with_seconds_suffix,
        test_short_unknown_text_passes_through_unchanged,
        test_short_defeat_n_opponents,
        test_short_defeat_as_many_as_possible_with_time_limit,
        test_short_defeat_bounties_with_time_limit,
        test_short_arcana_challenge_countdown_target,
        test_short_element_characters_advantage_keeps_element_name,
        test_short_reaction_advantage_reorders_reaction_name_first,
        test_short_aligned_attacks_advantage,
        test_short_moonsign_levels_advantage,
        test_exact_match_translates_full_description,
        test_exact_match_translates_hiljetta_armor_description,
        test_exact_match_translates_knuckle_duckle_description_with_trailing_ellipsis,
        test_exact_match_translates_stage_effect_keeps_bold_markup,
        test_exact_no_match_falls_back_to_english_untouched,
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
