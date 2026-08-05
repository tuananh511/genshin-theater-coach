"""
vi_localize.py — Vietnamese localization for wiki-sourced text (Task 9.5).

No LLM/AI is used here — Architecture.md already decided this project stays
"thuần code, không dùng AI" for its data layer, so this follows that instead
of adding a model dependency just for this. Two independent mechanisms:

1. Short template labels (`target`, `level_raw`, `advantage`): these fields
   are built from a small fixed vocabulary that repeats verbatim in nearly
   every Act ("Easy Mode", "Defeat all opponents", "X reactions have an
   advantage"...). Safe to substring-replace because it's fixed vocabulary,
   not free prose — there's no sentence structure to get wrong.

2. Free-form text (`description`, `stage_effects`): this is narrative/
   mechanic prose written by Fandom editors, NOT an official game string, so
   there's no safe mechanical way to translate a fragment of it in isolation.
   Same convention as app/enemy_data.py ("chỉ hardcode đã xác nhận"): only
   text that's been hand-translated and added to TEXT_VI below comes back in
   Vietnamese; anything not yet in the dict is returned in English untouched
   (never a crash, never a mangled partial translation). Add entries here as
   new Acts/Arcana Challenges/bosses show up.

Element/reaction names (Pyro, Hydro, Electro-Charged...) are deliberately
NOT translated anywhere in this file — app/enemy_data.py's own hand-written
notes already keep these in English (e.g. "Khiên Geo", "phản ứng Overload
(Pyro+Electro)"), so this matches the convention already established in this
codebase rather than introducing a second, inconsistent one.

IMPORTANT for TEXT_VI: keys must match the raw string exactly as returned by
theater_collector.py, including any literal `<br>` — do not strip it, the
frontend's wikiToHtml() still needs `<br>` present to render line breaks. If
a key doesn't match byte-for-byte (extra space, different punctuation), the
lookup just misses and the original English is shown — nothing breaks, but
double-check the exact raw value (e.g. print it once) if a translation you
added doesn't seem to show up.
"""
from __future__ import annotations

# --- Mechanism 1: fixed template labels — used for target / level_raw / advantage ---

_SHORT_PHRASE_VI: dict[str, str] = {
    # level_raw difficulty labels
    "Hard/Visionary Mode": "Chế độ Khó/Thị Kiến",
    "Easy Mode": "Chế độ Dễ",
    "Normal Mode": "Chế độ Thường",
    "Hard Mode": "Chế độ Khó",
    "Visionary Mode": "Chế độ Thị Kiến",
    # target labels
    "Star Challenge Defeat all opponents within": "Thử Thách Sao: Đánh bại tất cả đối thủ trong vòng",
    "Star Challenge": "Thử Thách Sao",
    "Defeat all opponents": "Đánh bại tất cả đối thủ",
    # advantage labels
    "reactions have an advantage": "phản ứng có lợi thế",
    "Levels have an advantage": "có lợi thế",
}

# --- Mechanism 2: exact full-text lookup — used for description / stage_effects ---

TEXT_VI: dict[str, str] = {
    (
        "A duck-shaped combat machine built from scrap metal and powered by kuuvahki. "
        "It is programmed with a variety of strategies.<br>After the battle begins, "
        "it will enter Duckstruction Mode, becoming more aggressive, generating a Ward "
        "for itself, and summoning floating Stamping Devices to harass you.<br>When this "
        "happens, you must first deal with the Stamping Devices. Deal DMG with "
        "Electro-Charged or Lunar-Charged reactions, or destroy them directly, to fry "
        "their circuits and cause them to attack Knuckle Duckle's Ward instead."
    ): (
        "Một cỗ máy chiến đấu hình con vịt được chế tạo từ kim loại phế liệu, vận hành "
        "bằng kuuvahki. Nó được lập trình với nhiều chiến thuật khác nhau.<br>Sau khi trận "
        "đấu bắt đầu, nó sẽ chuyển sang Chế độ Duckstruction, trở nên hung hãn hơn, tự tạo "
        "Khiên (Ward) cho bản thân, và triệu hồi các Thiết Bị Dập Khuôn (Stamping Devices) "
        "bay lượn để quấy nhiễu bạn.<br>Khi điều này xảy ra, bạn phải xử lý các Thiết Bị Dập "
        "Khuôn trước. Gây sát thương bằng phản ứng Điện-Cảm (Electro-Charged) hoặc "
        "Nguyệt-Cảm (Lunar-Charged), hoặc phá huỷ trực tiếp, để chập mạch khiến chúng quay "
        "sang tấn công Khiên của Knuckle Duckle thay vào đó."
    ),
    (
        "Keep fighting until the countdown ends. End the stage with at least one character "
        "left standing to successfully complete the challenge. Each opponent you defeat "
        "will take time off the countdown.<br>Once the challenge begins, all party members "
        "will continuously lose small amounts of HP."
    ): (
        "Tiếp tục chiến đấu cho đến khi đồng hồ đếm ngược kết thúc. Kết thúc màn chơi với "
        "ít nhất 1 nhân vật còn sống để hoàn thành thử thách. Mỗi đối thủ bị đánh bại sẽ "
        "trừ bớt thời gian trên đồng hồ đếm ngược.<br>Sau khi thử thách bắt đầu, toàn bộ "
        "đội hình sẽ liên tục mất một lượng nhỏ HP."
    ),
}


def _localize_short(raw: str) -> str:
    text = raw
    for en, vi in _SHORT_PHRASE_VI.items():
        text = text.replace(en, vi)
    return text


def localize(raw: str | None, *, short: bool = False) -> str | None:
    """
    short=True  -> mechanism 1, for target/level_raw/advantage.
    short=False (default) -> mechanism 2, for description/stage_effects.
    """
    if raw is None:
        return None
    if short:
        return _localize_short(raw)
    return TEXT_VI.get(raw, raw)
