"""
vi_localize.py — Vietnamese localization for wiki-sourced text (Task 9.5,
expanded Task 9.6).

No LLM/AI is used here — Architecture.md already decided this project stays
"thuần code, không dùng AI" for its data layer, so this follows that instead
of adding a model dependency just for this. Two independent mechanisms:

1. Short template labels (`target`, `level_raw`, `advantage`): these fields
   are built from a small fixed vocabulary that repeats in nearly every Act,
   but several of them carry a variable NUMBER inside otherwise-fixed
   wording ("Defeat 18 opponents", "at least 12", "within 80s", "not less
   than 35%"). Task 9.5's plain substring dict could only match phrases with
   no variable part, so those numbered templates silently fell through
   untranslated. Task 9.6 replaces it with an ORDERED LIST of (regex,
   replacement) pairs applied via re.sub — same "fixed vocabulary, not free
   prose" safety argument as before, just with `\d+` capture groups instead
   of exact strings so the number rides along unchanged. Still 100%
   deterministic, still zero risk of mistranslating prose, because every
   pattern here still requires the fixed surrounding wording to match.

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
codebase rather than introducing a second, inconsistent one. Same rule now
also applies to proper nouns like "Villain", "Ley Line Monolith", "Moonsign"
— kept in English, only the surrounding sentence is translated.

IMPORTANT for TEXT_VI: keys must match the raw string exactly as returned by
theater_collector.py, including any literal `<br>` — do not strip it, the
frontend's wikiToHtml() still needs `<br>` present to render line breaks.
Task 9.6 fixed one real instance of this: the Act 3 (Knuckle Duckle) entry
was missing the trailing "..." that the actual wiki text ends with, so the
lookup silently missed and the English original showed up in the UI despite
a translation already sitting in this file. If a key doesn't match
byte-for-byte (extra space, different punctuation, a trailing ellipsis), the
lookup just misses and the original English is shown — nothing breaks, but
double-check the exact raw value (e.g. print it once, or read it straight
from cache/theater/theater_cache.json) if a translation you added doesn't
seem to show up.
"""
from __future__ import annotations

import re

# --- Mechanism 1: fixed-vocabulary templates with optional numbers ---
# Applied in order via re.sub. Order matters only where one pattern's match
# is a substring of another's surrounding text — more specific / longer
# patterns are listed first so they get first pick before a shorter generic
# pattern could partially match.

_SHORT_PATTERNS_VI: list[tuple[str, str]] = [
    # --- level_raw difficulty labels (no numbers to capture, plain swap) ---
    (r"Hard/Visionary Mode", "Chế độ Khó/Thị Kiến"),
    (r"Easy Mode", "Chế độ Dễ"),
    (r"Normal Mode", "Chế độ Thường"),
    (r"Hard Mode", "Chế độ Khó"),
    (r"Visionary Mode", "Chế độ Thị Kiến"),

    # --- target: specific multi-clause templates first (contain a nested
    #     "Defeat ..." that the generic rules below would otherwise mangle) ---
    (
        r"Prevent the Ley Line Monolith's destruction\. "
        r"Defeat opponents to deplete the timer",
        "Ngăn chặn Cột Trụ Ley Line bị phá huỷ. Đánh bại đối thủ để giảm đồng hồ đếm ngược",
    ),
    (
        r"Ley Line Monolith's remaining HP not less than",
        "HP còn lại của Cột Trụ Ley Line không dưới",
    ),
    (
        r"Defeat as many opponents as possible \(at least (\d+)\) within the time limit \((\d+)s\)",
        r"Đánh bại càng nhiều đối thủ càng tốt (tối thiểu \1) trong giới hạn thời gian (\2 giây)",
    ),
    (
        r"Defeat a specific number of Bounties \((\d+)\) within the time limit \((\d+)s\)",
        r"Đánh bại một số lượng Bounty nhất định (\1) trong giới hạn thời gian (\2 giây)",
    ),
    (
        r"Defeat powerful opponent\(s\) within the time limit",
        "Đánh bại (các) đối thủ mạnh trong giới hạn thời gian",
    ),
    (
        r"Defeat the Villain\(s\) within the time limit",
        "Đánh bại (các) Villain trong giới hạn thời gian",
    ),
    (
        r"Star Challenge Complete the main challenge objective within",
        "Thử Thách Sao: Hoàn thành mục tiêu thử thách chính trong vòng",
    ),
    (
        r"Star Challenge Defeat all opponents within",
        "Thử Thách Sao: Đánh bại tất cả đối thủ trong vòng",
    ),
    (r"Arcana Challenge", "Thử Thách Arcana"),
    (r"Keep fighting until the countdown ends", "Tiếp tục chiến đấu cho đến khi hết giờ"),
    # generic "Defeat N opponents" (Star Challenge sub-objectives etc.) —
    # deliberately after the more specific multi-clause patterns above so it
    # doesn't eat into them first.
    (r"Defeat (\d+) opponents", r"Đánh bại \1 đối thủ"),
    (r"Star Challenge", "Thử Thách Sao"),
    (r"Defeat all opponents", "Đánh bại tất cả đối thủ"),

    # --- advantage: element/reaction-family templates (capture the element/
    #     reaction name, keep it in English per this file's convention) ---
    (r"Characters who heal have an advantage", "Nhân vật hồi máu có lợi thế"),
    (r"([A-Za-z][\w\-]*) characters have an advantage", r"Nhân vật \1 có lợi thế"),
    (r"([A-Za-z][\w\-]*) reactions have an advantage", r"phản ứng \1 có lợi thế"),
    (r"([A-Za-z][\w\-]*)-aligned attacks have an advantage", r"Đòn đánh thuộc tính \1 có lợi thế"),
    (r"([A-Za-z][\w\-]*) Levels have an advantage", r"Cấp \1 có lợi thế"),
    (r"Levels have an advantage", "có lợi thế"),
    (r"Elemental effects advantage", "Lợi thế hiệu ứng nguyên tố"),
    (r"Environmental hazards present", "Có hiểm hoạ môi trường"),
    (r"Focus fire on a single enemy", "Tập trung hoả lực vào 1 kẻ địch"),
    (r"Powerful foes present", "Có kẻ địch mạnh xuất hiện"),
    (r"Rapid movement has an advantage", "Di chuyển nhanh có lợi thế"),
    (r"Shields have an advantage", "Khiên có lợi thế"),
    (r"Bows have an advantage", "Cung có lợi thế"),

    # --- final cleanup: leftover "(Ns)" / "Ns" second-count suffixes that
    #     weren't part of one of the multi-clause templates above (e.g.
    #     "Star Challenge Defeat all opponents within 65s" -> "...65 giây").
    #     Kept last so it never runs before a pattern that still needed the
    #     raw "\d+s" text to match against. ---
    (r"(\d+)s\b", r"\1 giây"),
]


def _localize_short(raw: str) -> str:
    text = raw
    for pattern, replacement in _SHORT_PATTERNS_VI:
        text = re.sub(pattern, replacement, text)
    return text


# --- Mechanism 2: exact full-text lookup — used for description / stage_effects ---

TEXT_VI: dict[str, str] = {
    # --- Act descriptions ---
    (
        "A duck-shaped combat machine built from scrap metal and powered by kuuvahki. "
        "It is programmed with a variety of strategies.<br>After the battle begins, "
        "it will enter Duckstruction Mode, becoming more aggressive, generating a Ward "
        "for itself, and summoning floating Stamping Devices to harass you.<br>When this "
        "happens, you must first deal with the Stamping Devices. Deal DMG with "
        "Electro-Charged or Lunar-Charged reactions, or destroy them directly, to fry "
        "their circuits and cause them to attack Knuckle Duckle's Ward instead..."
    ): (
        "Một cỗ máy chiến đấu hình con vịt được chế tạo từ kim loại phế liệu, vận hành "
        "bằng kuuvahki. Nó được lập trình với nhiều chiến thuật khác nhau.<br>Sau khi trận "
        "đấu bắt đầu, nó sẽ chuyển sang Chế độ Duckstruction, trở nên hung hãn hơn, tự tạo "
        "Khiên (Ward) cho bản thân, và triệu hồi các Thiết Bị Dập Khuôn (Stamping Devices) "
        "bay lượn để quấy nhiễu bạn.<br>Khi điều này xảy ra, bạn phải xử lý các Thiết Bị Dập "
        "Khuôn trước. Gây sát thương bằng phản ứng Điện-Cảm (Electro-Charged) hoặc "
        "Nguyệt-Cảm (Lunar-Charged), hoặc phá huỷ trực tiếp, để chập mạch khiến chúng quay "
        "sang tấn công Khiên của Knuckle Duckle thay vào đó..."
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
    (
        "Keep fighting until the countdown ends. End the stage with at least one character "
        "left standing to successfully complete the challenge. Each opponent you defeat "
        "will take time off the countdown.<br>Once the challenge begins, Electro Bursts "
        "will periodically be set off, dealing Electro DMG to your active character."
    ): (
        "Tiếp tục chiến đấu cho đến khi đồng hồ đếm ngược kết thúc. Kết thúc màn chơi với "
        "ít nhất 1 nhân vật còn sống để hoàn thành thử thách. Mỗi đối thủ bị đánh bại sẽ "
        "trừ bớt thời gian trên đồng hồ đếm ngược.<br>Sau khi thử thách bắt đầu, các vụ nổ "
        "Electro sẽ định kỳ kích hoạt, gây sát thương Electro lên nhân vật đang xuất trận."
    ),
    (
        "In battle, the Nemesis will summon battle armor from three directions. This armor "
        "can enhance the Nemesis. Trigger Frozen on the Nemesis, or use Overloaded on her, "
        "to break her battle armor and prevent the armor from attaching to her. The Nemesis "
        "is enhanced according to the number of armor pieces attached, and should no armor "
        "attach, no enhancement effects will be granted. Additionally, if the battle armor "
        "attaches to the Nemesis and she is in Frozen state, the armor will automatically "
        "apply a Shatter reaction, dealing a large amount of DMG as the frozen armor breaks "
        "and falls to the ground. Battle armor that has fallen to the ground will increase "
        "the ATK of all characters within a certain range."
    ): (
        "Trong trận đấu, Nemesis sẽ triệu hồi giáp chiến đấu từ ba hướng. Giáp này có thể "
        "tăng cường sức mạnh cho Nemesis. Gây Đóng Băng (Frozen) lên Nemesis, hoặc dùng phản "
        "ứng Quá Tải (Overloaded) lên cô ta, để phá huỷ giáp và ngăn giáp gắn vào người cô "
        "ta. Nemesis được tăng cường theo số mảnh giáp đã gắn vào; nếu không mảnh giáp nào "
        "gắn vào thì không có hiệu ứng tăng cường nào cả. Ngoài ra, nếu giáp gắn vào Nemesis "
        "khi cô ta đang ở trạng thái Đóng Băng, giáp sẽ tự động kích hoạt phản ứng Vỡ Băng "
        "(Shatter), gây lượng sát thương lớn khi lớp giáp đóng băng vỡ ra và rơi xuống đất. "
        "Giáp đã rơi xuống đất sẽ tăng ATK cho mọi nhân vật trong một phạm vi nhất định."
    ),
    (
        "During combat, the Nemesis will deploy a Suppression Field to strengthen itself "
        "and place 4 detection devices protected by Hydro Wards. After the field is active "
        "for a while, the Nemesis will unleash a single wide AoE attack and retrieve the "
        "remaining detection devices. It will then gain a Hydro Ward whose absorption is "
        "based on the number of devices retrieved. Detection devices will be destroyed when "
        "their Hydro Ward is broken or if they are Frozen and then affected by Shatter, "
        "Melt, or other Elemental Reaction DMG. After all detection devices are destroyed, "
        "the Suppression Field will also be destroyed, and the Nemesis will be paralyzed "
        "temporarily."
    ): (
        "Trong trận đấu, Nemesis sẽ triển khai một Trường Áp Chế (Suppression Field) để tự "
        "tăng cường sức mạnh, đồng thời đặt 4 thiết bị dò tìm được bảo vệ bởi Khiên Hydro "
        "(Hydro Ward). Sau khi trường này hoạt động một thời gian, Nemesis sẽ tung một đòn "
        "AoE diện rộng và thu hồi các thiết bị dò tìm còn lại. Sau đó nó sẽ nhận một Khiên "
        "Hydro có lượng hấp thụ phụ thuộc vào số thiết bị thu hồi được. Thiết bị dò tìm sẽ "
        "bị phá huỷ khi Khiên Hydro của chúng bị phá vỡ, hoặc khi chúng bị Đóng Băng rồi "
        "trúng sát thương từ phản ứng Vỡ Băng (Shatter), Tan Chảy (Melt), hay phản ứng "
        "nguyên tố khác. Sau khi toàn bộ thiết bị dò tìm bị phá huỷ, Trường Áp Chế cũng sẽ "
        "bị phá huỷ, và Nemesis sẽ tạm thời bị tê liệt."
    ),
    (
        "A mysterious ruin machine that can reconfigure itself into various forms. In "
        "battle, the Perpetual Mechanical Array will enter the Absolute Defense state, in "
        "which it splits and summons several different kinds of Ruin Sentinels. After "
        "defeating the enhanced Ruin Sentinels, Absolute Defense state will be removed and "
        "it will enter a weakened state."
    ): (
        "Một cỗ máy phế tích bí ẩn có thể tự tái cấu hình thành nhiều hình dạng khác nhau. "
        "Trong trận đấu, Perpetual Mechanical Array sẽ vào trạng thái Phòng Thủ Tuyệt Đối "
        "(Absolute Defense), tách ra và triệu hồi nhiều loại Người Canh Giữ Phế Tích (Ruin "
        "Sentinel) khác nhau. Sau khi đánh bại các Ruin Sentinel đã được tăng cường, trạng "
        "thái Phòng Thủ Tuyệt Đối sẽ biến mất và nó sẽ chuyển sang trạng thái suy yếu."
    ),

    # --- Stage effects (keep the leading '''Bold Name''': so wikiToHtml can
    #     still turn it into <strong>...</strong> on the frontend) ---
    (
        "'''Treacherous Thunder''': A period of time after the challenge begins, thunder "
        "will descend and strike your characters."
    ): (
        "'''Sấm Sét Hiểm Ác''': Một khoảng thời gian sau khi thử thách bắt đầu, sấm sét sẽ "
        "giáng xuống và đánh trúng nhân vật của bạn."
    ),
    (
        "'''Enemy En Garde''': Opponents within a certain radius of opponents affected by "
        "this buff have their ATK increased by 50% and their All Elemental and Physical "
        "RES increased by 30%."
    ): (
        "'''Kẻ Địch Cảnh Giác''': Các đối thủ trong một bán kính nhất định quanh đối thủ "
        "mang buff này sẽ được tăng 50% ATK và tăng 30% kháng Nguyên Tố lẫn Vật Lý."
    ),
    (
        "'''Performance Restricted Zone''': Danger zones that constantly move will appear "
        "when the challenge begins. When a character is in these dangerous areas, you will "
        "take True DMG from the Prohibition for every 2s you stay within a danger zone."
    ): (
        "'''Vùng Hạn Chế Biểu Diễn''': Các vùng nguy hiểm liên tục di chuyển sẽ xuất hiện "
        "khi thử thách bắt đầu. Khi nhân vật đứng trong vùng nguy hiểm này, bạn sẽ nhận Sát "
        "Thương Thật từ lệnh Cấm mỗi 2 giây ở trong đó."
    ),
    (
        "'''Concealed Corruption''': Once the challenge begins, all party members will "
        "continuously lose small amounts of HP"
    ): (
        "'''Ô Nhiễm Ẩn Giấu''': Ngay khi thử thách bắt đầu, toàn bộ đội hình sẽ liên tục "
        "mất một lượng nhỏ HP"
    ),
    (
        "'''Desolation''': A Dendro Cluster will chase characters around once the challenge "
        "begins. When the Cluster touches a character or opponents, it will deal immense "
        "Dendro DMG to them. If it touches a character, it will disappear. The size and DMG "
        "dealt by these clusters will gradually bleed away and grow smaller, but its speed "
        "will also gradually increase."
    ): (
        "'''Hoang Tàn''': Một Cụm Dendro (Dendro Cluster) sẽ đuổi theo nhân vật ngay khi "
        "thử thách bắt đầu. Khi Cụm chạm vào nhân vật hoặc đối thủ, nó sẽ gây sát thương "
        "Dendro cực lớn lên mục tiêu đó. Nếu chạm vào nhân vật, nó sẽ biến mất. Kích thước "
        "và sát thương của các cụm này sẽ dần suy giảm và nhỏ lại, nhưng tốc độ của chúng "
        "cũng sẽ dần tăng lên."
    ),
    (
        "'''Electro Discharge''': Once the challenge begins, Electro Bursts will "
        "periodically be set off, dealing Electro DMG to your active character(s)"
    ): (
        "'''Phóng Điện''': Ngay khi thử thách bắt đầu, các vụ nổ Electro sẽ định kỳ kích "
        "hoạt, gây sát thương Electro lên (các) nhân vật đang xuất trận"
    ),
    (
        "'''Survival Pressure''': A period of time after the challenge begins, all party "
        "members will continuously lose small amounts of HP."
    ): (
        "'''Áp Lực Sinh Tồn''': Một khoảng thời gian sau khi thử thách bắt đầu, toàn bộ đội "
        "hình sẽ liên tục mất một lượng nhỏ HP."
    ),
    (
        "'''Enemy Stunt Double''': The HP Percentage of all opponents affected by this will "
        "change at intervals: After changing, all their HP% values will be the same as the "
        "HP% of the affected opponent with the highest current HP%."
    ): (
        "'''Thế Thân Kẻ Địch''': % HP của toàn bộ đối thủ chịu ảnh hưởng sẽ thay đổi theo "
        "chu kỳ: sau khi thay đổi, %HP của tất cả sẽ bằng %HP hiện tại cao nhất trong số "
        "các đối thủ bị ảnh hưởng."
    ),
    (
        "'''Thrilling Duel''': When the active character is within the Duel Zone of an "
        "elite opponent, that character's DMG will be increased by 40%. When they are "
        "outside a Duel Zone, they will take DMG every 2s."
    ): (
        "'''Đấu Tay Đôi Kịch Tính''': Khi nhân vật đang xuất trận ở trong Vùng Đấu Tay Đôi "
        "(Duel Zone) của một đối thủ tinh anh, sát thương của nhân vật đó sẽ tăng 40%. Khi "
        "ở ngoài Vùng Đấu Tay Đôi, nhân vật sẽ nhận sát thương mỗi 2 giây."
    ),
}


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
