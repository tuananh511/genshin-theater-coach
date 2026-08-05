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
    assert out == "Thử Thách Sao: Đánh bại tất cả đối thủ trong vòng 80s"


def test_short_unknown_text_passes_through_unchanged() -> None:
    raw = "Lv. 90"
    assert localize(raw, short=True) == raw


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
        test_exact_match_translates_full_description,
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
